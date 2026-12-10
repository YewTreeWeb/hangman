import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import type { ShieldKind } from "@/components/gameBoard";
import { useAutoClose } from "@/hooks/useRoundTimers";
import {
  FRIEND_TIMEOUT_MS,
  IDLE_LINE,
  IDLE_MS,
  type MessageReply,
  type StartReply,
} from "@/lib/friendApi";
import { pickZapped } from "@/lib/guess";
import { getPowers, getSpecialPowers } from "@/lib/powerList";
import { getWord, revealWord, settleLoss } from "@/lib/utils";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type {
  CallLine,
  LevelKey,
  PowerTypes,
  Shields,
} from "@/types/game-types";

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
      setRound({
        ...getWord(category, difficulty),
        guessedLetters: [],
        status: "in-progress",
      });
      resetPowers(false);
    }, 1000);

  const state = {
    lives,
    usedPowers: activePowers,
    unlockPowers: !!unlockPowers,
  };

  const call = useCall(difficulty);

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
      bernardsWatch: () => {},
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
    call: call.call,
    setCallRecording: call.setRecording,
    sendCallMessage: call.sendCallMessage,
    hangUp: call.hangUp,
    resetPowers,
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

  useAutoClose(showShield, () => setShowShield(false), 3000);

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

const postFriend = async <Reply>(
  operation: string,
  body: Record<string, string>,
): Promise<Reply> => {
  const res = await fetch(`/api/friend/${operation}`, {
    method: "POST",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(FRIEND_TIMEOUT_MS),
  });

  if (!res.ok) throw new Error(`Friend API ${operation} failed: ${res.status}`);

  return res.json();
};

// The Friend's voice; if the browser blocks playback the text still shows
const playVoice = (audio?: string) => {
  if (!audio) return null;

  const voice = new Audio(audio);

  voice.play().catch(() => {});

  return voice;
};

// Plays the Friend's lines, and silences them when the Call ends or the game unmounts
function useFriendVoice() {
  const playing = useRef<HTMLAudioElement | null>(null);

  const stop = () => playing.current?.pause();

  useEffect(() => () => playing.current?.pause(), []);

  return {
    play: (audio?: string) => {
      stop();
      playing.current = playVoice(audio);
    },
    stop,
  };
}

/**
 * Phone a Friend's Call. The round timer is paused while it is open. The
 * Power is only used up once the Friend has answered; hanging up first, or a
 * Call that fails to connect, gives it back.
 */
function useCall(difficulty: LevelKey) {
  const { category, round, setRound } = useGameStore();
  const { cancelPower } = useUserStore();

  const [open, setOpen] = useState(false);
  const [friend, setFriend] = useState("");
  const [callId, setCallId] = useState("");
  const [transcript, setTranscript] = useState<CallLine[]>([]);
  const noAnswer = useNoAnswer();
  // The mic is recording; the player is talking, so the Call isn't idle
  const [recording, setRecording] = useState(false);

  // Bumped on every start and Hang-up so a late answer can tell it is stale
  const attempt = useRef(0);

  // The Friend's Hang-up line stays on screen briefly before the Call closes
  const [friendHungUp, setFriendHungUp] = useState(false);

  const voice = useFriendVoice();

  useAutoClose(friendHungUp, () => close(true), HANG_UP_LINGER_MS);

  const say = (line: CallLine) => setTranscript((prev) => [...prev, line]);

  const message = useCallMessage(attempt, {
    say,
    play: voice.play,
    hangUp: () => setFriendHungUp(true),
  });

  useIdleHangUp(
    open && callId !== "" && !friendHungUp && !recording && !message.waiting,
    transcript.length,
    () => {
      hangUpOn(callId);
      say({ from: "friend", text: IDLE_LINE });
      setFriendHungUp(true);
    },
  );

  const close = (answered: boolean) => {
    attempt.current += 1;
    voice.stop();
    setOpen(false);
    setFriendHungUp(false);
    setRecording(false);
    message.stopWaiting();
    setRound({ timerPaused: false });

    if (!answered) cancelPower("Phone a Friend");
  };

  const hangUpOn = (id: string) =>
    postFriend("hang-up", { callId: id }).catch(() => {});

  const startCall = async () => {
    const thisAttempt = ++attempt.current;

    setOpen(true);
    setFriend("");
    setCallId("");
    setTranscript([]);
    setRound({ timerPaused: true });

    try {
      const answer = await postFriend<StartReply>("start", {
        word: round.word,
        category,
        difficulty,
      });

      // The player hung up while it rang; end the Call the server just opened
      if (attempt.current !== thisAttempt) return hangUpOn(answer.callId);

      setCallId(answer.callId);
      setFriend(answer.friend);
      say({ from: "friend", text: answer.reply });
      voice.play(answer.audio);
    } catch {
      if (attempt.current !== thisAttempt) return;

      close(false);
      noAnswer.show();
    }
  };

  const hangUp = () => {
    if (callId) hangUpOn(callId);

    close(callId !== "");
  };

  return {
    call: {
      open,
      friend,
      callId,
      transcript,
      noAnswer: noAnswer.showing,
      ended: friendHungUp,
      waiting: message.waiting,
    },
    startCall,
    sendCallMessage: (text: string) => message.send(callId, text),
    hangUp,
    setRecording,
  };
}

const HANG_UP_LINGER_MS = 3000;

// The No Answer notice, which closes on its own after a moment
function useNoAnswer() {
  const [showing, setShowing] = useState(false);

  useAutoClose(showing, () => setShowing(false), 3000);

  return { showing, show: () => setShowing(true) };
}

// Shown when a reply fails or times out; the Call stays open so they can retry
const CONNECTION_LOST: CallLine = {
  from: "notice",
  text: "Connection lost. Try sending that again.",
};

type CallSide = {
  say: (line: CallLine) => void;
  play: (audio?: string) => void;
  hangUp: () => void;
};

/**
 * One message to the Friend and their reply, and whether the player is still
 * waiting on it. A reply that fails or times out is a lost connection.
 */
function useCallMessage(
  attempt: RefObject<number>,
  { say, play, hangUp }: CallSide,
) {
  const [waiting, setWaiting] = useState(false);

  const send = async (callId: string, text: string) => {
    const thisAttempt = attempt.current;

    say({ from: "player", text });
    setWaiting(true);

    const answer = await postFriend<MessageReply>("message", {
      callId,
      text,
    }).catch(() => undefined);

    // The player hung up while the Friend was thinking
    if (attempt.current !== thisAttempt) return;

    setWaiting(false);

    if (!answer) return say(CONNECTION_LOST);

    say({ from: "friend", text: answer.reply });
    play(answer.audio);

    if (answer.hangUp) hangUp();
  };

  return { waiting, send, stopWaiting: () => setWaiting(false) };
}

// Fires after IDLE_MS with no new activity while watching
function useIdleHangUp(
  watching: boolean,
  activity: number,
  onIdle: () => void,
) {
  const fire = useEffectEvent(onIdle);

  useEffect(() => {
    if (!watching) return;

    const timer = setTimeout(fire, IDLE_MS);

    return () => clearTimeout(timer);
  }, [watching, activity]);
}

/**
 * Potions and Revival. On hard levels each has a chance to fail, and a red
 * potion can poison the player instead of healing.
 */
function useRiskyPowers(hardMode: boolean) {
  const { lives, setLives } = useUserStore();

  const [reviving, setReviving] = useState(false);
  const [extraLife, setExtraLife] = useState(false);
  const [poisoned, setPoisoned] = useState(false);
  const [failedPower, setFailedPower] = useState(false);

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
    reset: () => {
      setExtraLife(false);
      setReviving(false);
    },
    bluePotion: () => {
      if (sideEffect(0.1)) return setFailedPower(true);

      if (canHeal) setLives(lives + 1);
    },
    redPotion: () => {
      if (sideEffect(0.1)) return poison();

      if (canHeal) setLives(lives + 2);

      setExtraLife(true);
    },
    revival: () => (sideEffect(0.2) ? setFailedPower(true) : setReviving(true)),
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
