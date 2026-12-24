import {
  Bomb,
  Clock,
  CloudLightning,
  FastForward,
  FlaskConical,
  Lightbulb,
  type LucideIcon,
  Phone,
  Repeat,
  Search,
  Shield,
  ShieldPlus,
  Star,
  TestTube,
  Zap,
} from "lucide-react";
import { createElement } from "react";

import { powersCanFail } from "@/lib/guess";
import type { LevelKey, PowerTypes } from "@/types/game-types";

type PowerActions = {
  clue: () => void;
  reveal: () => void;
  shield: () => void;
  skip: () => void;
  zap: () => void;
  phoneAFriend: () => void;
};

type SpecialPowerActions = {
  potion: () => void;
  redPotion: () => void;
  revival: () => void;
  superZap: () => void;
  superShield: () => void;
  bernardsWatch: () => void;
  magicStar: () => void;
  bomb: () => void;
};

export type PowerState = {
  lives: number;
  usedPowers: string[];
  unlockPowers: boolean;
  friendAvailable: boolean;
};

type PowerLevel = Exclude<LevelKey, "executioner">;

const unlockCost = {
  Clue: { easy: 0, medium: 0, hard: 300 },
  Reveal: { easy: 300, medium: 300, hard: 600 },
  Shield: { easy: 0, medium: 0, hard: 300 },
  Skip: { easy: 0, medium: 0, hard: 500 },
  Zap: { easy: 250, medium: 250, hard: 500 },
} satisfies Record<string, Record<PowerLevel, number>>;

interface NamedPower<Name extends string> extends PowerTypes {
  name: Name;
}

const power = <Name extends string>(
  name: Name,
  description: string,
  icon: LucideIcon,
  onUse: () => void,
): NamedPower<Name> => ({
  name,
  description,
  Icon: () => createElement(icon, { className: "size-5" }),
  multiUse: false,
  active: true,
  onUse,
});

const lockable = (
  base: NamedPower<keyof typeof unlockCost>,
  difficulty: PowerLevel,
  locked?: boolean,
): PowerTypes => {
  const cost = unlockCost[base.name][difficulty];

  return { ...base, locked: locked ?? cost > 0, toUnlock: cost };
};

/**
 * Lists the normal powers on offer, each locked until bought where the level charges for it.
 *
 * @param actions - What each power does when used.
 * @param difficulty - The level; executioner has no normal powers.
 * @param state - The lives, used powers, Magic Star unlock and whether a Call can work.
 * @returns The normal powers, with Phone a Friend only on easy and medium while a Call can work.
 */
export const getPowers = (
  actions: PowerActions,
  difficulty: LevelKey,
  state: PowerState,
): PowerTypes[] => {
  if (difficulty === "executioner") return [];

  const starLocked = !state.unlockPowers;

  return [
    lockable(
      power(
        "Clue",
        "Provides a hint for the current word.",
        Lightbulb,
        actions.clue,
      ),
      difficulty,
    ),
    lockable(
      power(
        "Reveal",
        "Reveals a letter in the current word.",
        Search,
        actions.reveal,
      ),
      difficulty,
      starLocked,
    ),
    lockable(
      power(
        "Shield",
        "Protects the player from one incorrect guess.",
        Shield,
        actions.shield,
      ),
      difficulty,
    ),
    lockable(
      power("Skip", "Skips the current word.", FastForward, actions.skip),
      difficulty,
    ),
    lockable(
      power(
        "Zap",
        "Removes five incorrect letters from the current word.",
        Zap,
        actions.zap,
      ),
      difficulty,
      starLocked,
    ),
    ...((difficulty === "easy" || difficulty === "medium") &&
    state.friendAvailable
      ? [
          power(
            "Phone a Friend",
            "Rings a Friend for help with the current word.",
            Phone,
            actions.phoneAFriend,
          ),
        ]
      : []),
  ];
};

/**
 * Lists the special powers Feeling Lucky can win. On medium and hard the
 * potions, Revival and Bernard's Watch say their chance of failing.
 *
 * @param actions - What each special power does when used.
 * @param difficulty - The level; executioner offers only Bernard's Watch.
 * @param state - The lives and used powers that decide which powers are active.
 * @returns The special powers, with Magic Star in place of Bernard's Watch on easy.
 */
export const getSpecialPowers = (
  actions: SpecialPowerActions,
  difficulty: LevelKey,
  state: PowerState,
): PowerTypes[] => {
  const chance = (percent: number, effect: string) =>
    powersCanFail(difficulty) ? ` (${percent}% chance of ${effect})` : "";

  const canHeal = state.lives < 3;

  const watchPower = {
    ...power(
      "Bernard's Watch",
      `Pause the timer for two rounds.${chance(20, "not working")}`,
      Clock,
      actions.bernardsWatch,
    ),
    weight: 3,
  };

  if (difficulty === "executioner") return [watchPower];

  return [
    {
      ...power(
        "Blue Potion",
        `Restores one health.${chance(10, "not working")}`,
        FlaskConical,
        actions.potion,
      ),
      active: canHeal,
    },
    {
      ...power(
        "Red Potion",
        `Restores one health and gives an extra life.${chance(10, "poisoning")}`,
        TestTube,
        actions.redPotion,
      ),
      active: canHeal,
    },
    {
      ...power(
        "Revival",
        `Restores one normal power.${chance(20, "not working")}`,
        Repeat,
        actions.revival,
      ),
      active: state.usedPowers.length > 0,
    },
    power(
      "Super Zap",
      "Removes ten incorrect letters from the current word.",
      CloudLightning,
      actions.superZap,
    ),
    power(
      "Super Shield",
      "Protects against losing one health and streak",
      ShieldPlus,
      actions.superShield,
    ),
    power(
      "Bomb",
      "A 50/50 chance of losing the game or winning the round with 1,000 bonus points.",
      Bomb,
      actions.bomb,
    ),
    difficulty === "easy"
      ? {
          ...power(
            "Magic Star",
            "Unlocks all powers, increases streak and reveals a word.",
            Star,
            actions.magicStar,
          ),
          locked: state.unlockPowers,
          toUnlock: 2000,
          weight: 2,
        }
      : watchPower,
  ];
};
