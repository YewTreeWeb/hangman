import type { LevelKey } from "@/types/game-types";

export const kbdKeys = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

export type RoundStatus = "in-progress" | "won" | "lost";

/**
 * Tells whether a level starts with the gallows built, so only the body's parts count.
 *
 * @param difficulty - The level, or null before one is chosen.
 * @returns True on hard and executioner.
 */
export const gallowsBuilt = (difficulty: LevelKey | null) =>
  difficulty === "hard" || difficulty === "executioner";

/**
 * Tells whether powers on a level carry a chance of failing: the potions,
 * Revival and Bernard's Watch can fail on hard and executioner only.
 *
 * @param difficulty - The level, or null before one is chosen.
 * @returns True on hard and executioner.
 */
export const powersCanFail = (difficulty: LevelKey | null) =>
  difficulty === "hard" || difficulty === "executioner";

/**
 * Gives how many wrong guesses lose a round on a level.
 *
 * @param difficulty - The level.
 * @returns 6 when the gallows start built, otherwise 11.
 */
export const maxWrongGuesses = (difficulty: LevelKey) =>
  gallowsBuilt(difficulty) ? 6 : 11;

/**
 * Counts misses, each of which draws one more part of the hangman. Repeated
 * letters are not de-duplicated, so callers pass each guess once.
 *
 * @param word - The round's word; a guess in it at any position is a hit.
 * @param guessed - Every letter guessed so far, hits and misses together.
 * @returns How many guesses missed, compared against maxWrongGuesses to lose.
 */
export const wrongGuesses = (word: string, guessed: string[]) =>
  guessed.filter((letter) => !word.includes(letter)).length;

/**
 * Decides whether a round is won, lost or still going after a guess.
 *
 * @param word - The round's word.
 * @param guessed - Every letter guessed so far.
 * @param difficulty - The level, which sets how many wrong guesses lose.
 * @returns "won" once every letter is guessed, "lost" at the level's limit, else "in-progress".
 */
export const roundStatus = (
  word: string,
  guessed: string[],
  difficulty: LevelKey,
): RoundStatus => {
  if ([...word].every((letter) => guessed.includes(letter))) return "won";

  return wrongGuesses(word, guessed) >= maxWrongGuesses(difficulty)
    ? "lost"
    : "in-progress";
};

/**
 * Picks random letters for the Zap powers to remove.
 *
 * @param word - The round's word, whose letters are never picked.
 * @param guessed - Letters already guessed, which are never picked.
 * @param amount - How many letters to pick at most.
 * @returns Up to amount letters that are neither in the word nor guessed.
 */
export const pickZapped = (word: string, guessed: string[], amount: number) =>
  [...kbdKeys.join("")]
    .filter((l) => !word.includes(l) && !guessed.includes(l))
    .sort(() => Math.random() - 0.5)
    .slice(0, amount);
