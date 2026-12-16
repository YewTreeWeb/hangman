import { useState } from "react";

import type { ShieldKind } from "@/components/gameBoard";
import { useCall, useFriendAvailable } from "@/hooks/useCall";
import { useAutoClose } from "@/hooks/useRoundTimers";
import { pickZapped } from "@/lib/guess";
import { getPowers, getSpecialPowers } from "@/lib/powerList";
import { newRound, revealWord, settleLoss } from "@/lib/utils";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type { LevelKey, PowerTypes, Shields } from "@/types/game-types";

const MAX_LIVES = 3;

const shieldKindOf = (shield: boolean, superShield: boolean): ShieldKind => {
  if (shield) return "shield";

  return superShield ? "super" : "none";
};

/**
 * Power state for one game: what each normal and special power does when
 * used, the shields and zapped letters guessing depends on, and the dialogs
 * powers open.
 */
export function usePowers(difficulty: LevelKey) {
  const { category, round, setRound, unlockPowers } = useGameStore();

  const { lives, activePowers, cancelPower } = useUserStore();

  const [zapped, setZapped] = useState<string[]>([]);
  const [revealing, setRevealing] = useState(false);

  const clue = useClue();
  const shields = useShields();
  const won = useWonPowers(difficulty);

  const risky = useRiskyPowers(
    difficulty === "hard" || difficulty === "executioner",
  );

  const zappedLetters = (amount: number) =>
    setZapped(pickZapped(round.word, round.guessedLetters, amount));

  // Clears per-round effects; a super shield survives a won round
  const resetPowers = (lost: boolean) => {
    clue.reset();
    shields.reset(lost);
    risky.reset();
    setZapped([]);
  };

  const skip = () =>
    setTimeout(() => {
      setRound(newRound(category, difficulty));
      resetPowers(false);
    }, 1000);

  const call = useCall(difficulty);

  const state = {
    lives,
    usedPowers: activePowers,
    unlockPowers: !!unlockPowers,
    friendAvailable: useFriendAvailable(round.word),
  };

  const powers = getPowers(
    {
      clue: clue.show,
      reveal: () => setRevealing(true),
      shield: shields.raiseShield,
      skip,
      zap: () => zappedLetters(5),
      phoneAFriend: call.startCall,
    },
    difficulty,
    state,
  );

  const bomb = useBomb(shields.shields, () => won.addWonPower("Bomb", 1));

  const specialPowers = getSpecialPowers(
    {
      potion: risky.bluePotion,
      redPotion: risky.redPotion,
      revival: risky.revival,
      superZap: () => zappedLetters(10),
      superShield: shields.raiseSuperShield,
      bernardsWatch: risky.bernardsWatch,
      magicStar: clue.magicStar,
      bomb: bomb.armBomb,
    },
    difficulty,
    state,
  );

  return {
    powers,
    specialPowers,
    ...won,
    shields: shields.shields,
    shieldKind: shields.shieldKind,
    zapped,
    showClue: clue.showClue,
    alwaysShowClue: clue.alwaysShowClue,
    showShield: shields.showShield,
    extraLife: risky.extraLife,
    poisoned: risky.poisoned,
    failedPower: risky.failedPower,
    closeFailedPower: risky.closeFailedPower,
    revealing,
    finishReveal: () => setRevealing(false),
    cancelReveal: () => {
      cancelPower("Reveal");
      setRevealing(false);
    },
    reviving: risky.reviving,
    reviveUsedPower: (power: string) => {
      risky.stopReviving();
      cancelPower(power);
    },
    ...bomb,
    call,
    resetPowers,
    watchFrozen: risky.watchFrozen,
  };
}

/**
 * The word's clue. The first magic star unlocks powers; later stars keep the
 * clue on screen for every round.
 */
function useClue() {
  const { unlockPowers, setUnlockPowers } = useGameStore();

  const [showClue, setShowClue] = useState(false);
  const [alwaysShowClue, setAlwaysShowClue] = useState(false);

  return {
    showClue,
    alwaysShowClue,
    show: () => setShowClue(true),
    reset: () => setShowClue(alwaysShowClue),
    magicStar: () => {
      setUnlockPowers(true);
      setAlwaysShowClue(alwaysShowClue || !!unlockPowers);
      setShowClue(showClue || !!unlockPowers);
      revealWord(0, 50);
    },
  };
}

// The shield and super shield, and the brief dialog when one goes up
function useShields() {
  const [shield, setShield] = useState(false);
  const [superShield, setSuperShield] = useState(false);
  const [showShield, setShowShield] = useState(false);

  useAutoClose(showShield, () => setShowShield(false));

  const raise = (activate: (on: boolean) => void) => {
    activate(true);
    setShowShield(true);
  };

  return {
    shields: { shield, superShield },
    shieldKind: shieldKindOf(shield, superShield),
    showShield,
    raiseShield: () => raise(setShield),
    raiseSuperShield: () => raise(setSuperShield),
    // A super shield survives a won round
    reset: (lost: boolean) => {
      setSuperShield(superShield && !lost);
      setShield(false);
    },
  };
}

// Special powers won during the game and how many of each are held
function useWonPowers(difficulty: LevelKey) {
  const [wonPowers, setWonPowers] = useState<Record<string, number>>({});

  const addWonPower = (name: string, change: number) =>
    setWonPowers((prev) => ({ ...prev, [name]: (prev[name] ?? 0) + change }));

  return {
    wonPowers,
    addWonPower,
    useSpecialPower: (power: PowerTypes) => {
      addWonPower(power.name, -1);
      power.onUse();
    },
    // executioner can only hold one special power at a time
    rollBlocked:
      difficulty === "executioner" &&
      Object.values(wonPowers).some((count) => count > 0),
  };
}

/**
 * Potions, Revival and Bernard's Watch. On hard levels each has a chance to fail, and a red
 * potion can poison the player instead of healing.
 */
function useRiskyPowers(hardMode: boolean) {
  const { lives, setLives } = useUserStore();

  const [reviving, setReviving] = useState(false);
  const [extraLife, setExtraLife] = useState(false);
  const [poisoned, setPoisoned] = useState(false);
  const [failedPower, setFailedPower] = useState(false);
  const [watchRounds, setWatchRounds] = useState(0);

  const sideEffect = (chance: number) => hardMode && Math.random() < chance;
  const canHeal = lives > 0 && lives < MAX_LIVES;

  const poison = () => {
    setPoisoned(true);
    setFailedPower(true);
    setTimeout(() => {
      setLives(lives - 1);
      setPoisoned(false);
    }, 1000);
  };

  return {
    reviving,
    extraLife,
    poisoned,
    failedPower,
    closeFailedPower: () => setFailedPower(false),
    stopReviving: () => setReviving(false),
    watchFrozen: watchRounds > 0,
    reset: () => {
      setExtraLife(false);
      setReviving(false);
      setWatchRounds((r: number) => Math.max(r - 1, 0));
    },
    bluePotion: () => {
      if (sideEffect(0.1)) return setFailedPower(true);

      if (canHeal) setLives(lives + 1);
    },
    redPotion: () => {
      if (sideEffect(0.1)) return poison();

      if (canHeal) setLives(Math.min(lives + 2, MAX_LIVES));

      setExtraLife(true);
    },
    revival: () => (sideEffect(0.2) ? setFailedPower(true) : setReviving(true)),
    bernardsWatch: () =>
      sideEffect(0.2) ? setFailedPower(true) : setWatchRounds(2),
  };
}

/**
 * The bomb's dialog state. A lost bomb sets lives to 0 and loses the round,
 * which shows the Game Over screen; only a super shield saves the player.
 */
function useBomb(shields: Shields, returnBomb: () => void) {
  const { setRound } = useGameStore();
  const { cancelPower } = useUserStore();

  const [bombArmed, setBombArmed] = useState(false);
  const [bombed, setBombed] = useState(false);

  return {
    bombArmed,
    bombed,
    armBomb: () => setBombArmed(true),
    // Gives the bomb back: frees its use and returns it to the held powers
    cancelBomb: () => {
      setBombArmed(false);
      cancelPower("Bomb");
      returnBomb();
    },
    detonateBomb: (won: boolean) => {
      setBombArmed(false);

      if (won) return revealWord(1000);

      settleLoss(shields, true);

      if (shields.superShield) return;

      setBombed(true);
      setRound({ status: "lost" });
    },
  };
}
