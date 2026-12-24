import type { LevelKey, PowerTypes } from "@/types/game-types";

const DEFAULT_WEIGHT = 10;

const ROLL_COSTS: Record<LevelKey, number> = {
  easy: 250,
  medium: 500,
  hard: 500,
  executioner: 800,
};

/**
 * Gives the points a Feeling Lucky roll takes from the score.
 *
 * @param difficulty - The level; medium and hard share a price.
 * @returns 250 on easy, 500 on medium and hard, 800 on executioner.
 */
export const rollCost = (difficulty: LevelKey) => ROLL_COSTS[difficulty];

/**
 * Makes a weighted pick of a special power. One extra slot of default weight
 * past the end of the list is the "nothing" outcome, except on executioner
 * where a roll always wins.
 *
 * @param powers - The special powers a roll can land on, each with an optional weight.
 * @param difficulty - The level, which decides whether a roll can land on nothing.
 * @param random - A number from 0 up to 1; Math.random() unless a test fixes it.
 * @returns The name of the power won, or null for nothing.
 */
export const rollSpecialPower = (
  powers: PowerTypes[],
  difficulty: LevelKey,
  random = Math.random(),
) => {
  const nothingWeight = difficulty === "executioner" ? 0 : DEFAULT_WEIGHT;

  const total =
    powers.reduce((sum, p) => sum + (p.weight ?? DEFAULT_WEIGHT), 0) +
    nothingWeight;

  let roll = random * total;

  return (
    powers.find((p) => (roll -= p.weight ?? DEFAULT_WEIGHT) < 0)?.name ?? null
  );
};

/**
 * Deals the three Cards of a Feeling Lucky pick, each its own roll, so a Card
 * can be Empty and two Cards can hold the same Special Power.
 *
 * @param powers - The special powers a Card can hold.
 * @param difficulty - The level, which decides whether a Card can be Empty.
 * @param random - Gives a number from 0 up to 1 per Card; Math.random unless a test fixes it.
 * @returns Three Power names, with null for an Empty Card.
 */
export const dealCards = (
  powers: PowerTypes[],
  difficulty: LevelKey,
  random = Math.random,
) =>
  Array.from({ length: 3 }, () =>
    rollSpecialPower(powers, difficulty, random()),
  );
