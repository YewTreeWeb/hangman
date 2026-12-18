import {
  faBolt,
  faBomb,
  faClock,
  faCloudBolt,
  faFlask,
  faForward,
  faLightbulb,
  faMagnifyingGlass,
  faPhone,
  faRepeat,
  faShield,
  faShieldHeart,
  faStar,
  faVial,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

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
  icon: IconDefinition,
  onUse: () => void,
): NamedPower<Name> => ({
  name,
  description,
  Icon: () => <FontAwesomeIcon icon={icon} size="lg" />,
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
        faLightbulb,
        actions.clue,
      ),
      difficulty,
    ),
    lockable(
      power(
        "Reveal",
        "Reveals a letter in the current word.",
        faMagnifyingGlass,
        actions.reveal,
      ),
      difficulty,
      starLocked,
    ),
    lockable(
      power(
        "Shield",
        "Protects the player from one incorrect guess.",
        faShield,
        actions.shield,
      ),
      difficulty,
    ),
    lockable(
      power("Skip", "Skips the current word.", faForward, actions.skip),
      difficulty,
    ),
    lockable(
      power(
        "Zap",
        "Removes five incorrect letters from the current word.",
        faBolt,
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
            faPhone,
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
  const mode = difficulty === "medium" || difficulty === "hard";

  const chance = (percent: number, effect: string) =>
    mode ? ` (${percent}% chance of ${effect})` : "";

  const canHeal = state.lives < 3;

  const getWatchPower = {
    ...power(
      "Bernard's Watch",
      `Pause the timer for two rounds.${chance(20, "not working")}`,
      faClock,
      actions.bernardsWatch,
    ),
    weight: 3,
  };

  if (difficulty === "executioner") return [getWatchPower];

  return [
    {
      ...power(
        "Blue Potion",
        `Restores one health.${chance(10, "not working")}`,
        faFlask,
        actions.potion,
      ),
      active: canHeal,
    },
    {
      ...power(
        "Red Potion",
        `Restores one health and gives an extra life.${chance(10, "poisoning")}`,
        faVial,
        actions.redPotion,
      ),
      active: canHeal,
    },
    {
      ...power(
        "Revival",
        `Restores one normal power.${chance(20, "not working")}`,
        faRepeat,
        actions.revival,
      ),
      active: state.usedPowers.length > 0,
    },
    power(
      "Super Zap",
      "Removes ten incorrect letters from the current word.",
      faCloudBolt,
      actions.superZap,
    ),
    power(
      "Super Shield",
      "Protects against losing one health and streak",
      faShieldHeart,
      actions.superShield,
    ),
    power(
      "Bomb",
      "A 50/50 chance of losing the game or winning the round with 1,000 bonus points.",
      faBomb,
      actions.bomb,
    ),
    difficulty === "easy"
      ? {
          ...power(
            "Magic Star",
            "Unlocks all powers, increases streak and reveals a word.",
            faStar,
            actions.magicStar,
          ),
          locked: state.unlockPowers,
          toUnlock: 2000,
          weight: 2,
        }
      : getWatchPower,
  ];
};
