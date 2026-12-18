import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import words from "@/data/words.json";
import type { RoundStatus } from "@/lib/guess";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type { LevelKey, Shields } from "@/types/game-types";

type WordsObjType = {
  word: string;
  hint: string;
};

const { setDifficulty, setPage, setUnlockPowers, setRound } =
  useGameStore.getState();

const { setScore, setLives, setSolved, setStreak, setActivePowers, setEarned } =
  useUserStore.getState();

/**
 * Joins class names, letting later Tailwind classes override earlier ones.
 *
 * @param inputs - Class names, conditionals and arrays, as clsx takes them.
 * @returns One merged class string.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Starts a fresh game: score, lives, streak, used powers and round. Only the
 * game's saved state is cleared, so the Player Name in hangman-user survives.
 */
export const resetGame = () => {
  setScore(0);
  setLives(3);
  setSolved(0);
  setStreak(0);
  setActivePowers([]);
  setRound({
    guessedLetters: [],
    status: "in-progress",
  });
  useGameStore.persist.clearStorage();
};

export const levelOptions: Record<
  LevelKey,
  { tries: number; timer: number | false; powers: boolean | number }
> = {
  easy: {
    tries: 14,
    timer: false,
    powers: true,
  },
  medium: {
    tries: 10,
    timer: 60,
    powers: 2,
  },
  hard: {
    tries: 8,
    timer: 30,
    powers: 1,
  },
  executioner: {
    tries: 5,
    timer: 20,
    powers: false,
  },
};

const wordLengths: Record<LevelKey, [number, number]> = {
  easy: [3, 5],
  medium: [6, 7],
  hard: [8, 10],
  executioner: [10, 99],
};

const wordScores: Record<LevelKey, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
  executioner: 4,
};

const randomWord = <T>(w: T[]) => w[Math.floor(Math.random() * w.length)]!;

const getWord = (cat: string, lvl: LevelKey) => {
  const lists: Record<string, WordsObjType[]> = words;

  const wordPool =
    cat === "Random" ? Object.values(lists).flat() : (lists[cat] ?? []);

  const [min, max] = wordLengths[lvl];

  const wordLvlSize = wordPool.filter(
    (w) => w.word.length >= min && w.word.length <= max,
  );

  return randomWord(wordLvlSize.length ? wordLvlSize : wordPool);
};

/**
 * Scores a word: 10 points per unique letter, times the level's word score.
 *
 * @param word - The word; repeated letters score once.
 * @param level - The level, whose word score multiplies the points.
 * @returns Points before any streak multiplier.
 */
export const wordPoints = (word: string, level: LevelKey) =>
  new Set(word).size * 10 * wordScores[level];

/**
 * Scores a won round, where a streak above 1 multiplies the word's points.
 *
 * @param word - The round's word.
 * @param level - The level being played.
 * @param streak - The player's streak before this round.
 * @returns The round's points.
 */
export const roundPoints = (word: string, level: LevelKey, streak: number) =>
  wordPoints(word, level) * Math.max(streak, 1);

/**
 * Ends the game and goes back to the home page. Clears the chosen level and
 * the power unlock as well as the game state resetGame clears, so the next
 * game starts from level selection.
 */
export const endGame = () => {
  setDifficulty(null);
  setUnlockPowers(false);
  resetGame();
  setPage("home");
};

/**
 * Adds a won round's points to the score and grows the streak.
 *
 * @param points - Bonus points on top of the round's own.
 * @param streakAddon - How much the streak grows.
 * @returns The points the round added, or 0 when no level is set.
 */
export const settleWin = (points = 0, streakAddon = 1) => {
  const { round, difficulty } = useGameStore.getState();
  const { score, streak } = useUserStore.getState();

  if (!difficulty) return 0;

  const roundedPoints = roundPoints(round.word, difficulty, streak);
  const totalPoints = roundedPoints + points;

  setScore(score + totalPoints);
  setEarned(totalPoints);
  setStreak(streak + streakAddon);

  return totalPoints;
};

/**
 * Settles a lost round. A super shield saves everything; otherwise the streak
 * resets, a bomb takes every life and a shield saves the life.
 *
 * @param shields - The shields up when the round was lost.
 * @param bomb - Whether a bomb lost the round.
 */
export const settleLoss = (shields: Shields, bomb = false) => {
  const { lives } = useUserStore.getState();

  if (lives === 0 || shields.superShield) return;

  setStreak(0);

  if (bomb) setLives(0);
  else if (!shields.shield) setLives(lives - 1);
};

/**
 * Wins the round by revealing the whole word, for powers that do so.
 *
 * @param points - Bonus points the power gives.
 * @param streak - How much the streak grows.
 */
export const revealWord = (points = 0, streak = 0) => {
  const { round } = useGameStore.getState();

  setRound({
    guessedLetters: [...new Set([...round.guessedLetters, ...round.word])],
    status: "won",
  });
  settleWin(points, streak);
};

/**
 * Starts a round with a random word that fits the level, from one category or
 * all of them for "Random". Falls back to any word in the pool when none fits.
 *
 * @param cat - The category, or "Random".
 * @param lvl - The level, which sets the word length and timer.
 * @returns The round's word, hint, empty guesses and starting time.
 */
export const newRound = (cat: string, lvl: LevelKey) => {
  const status: RoundStatus = "in-progress";

  return {
    ...getWord(cat, lvl),
    guessedLetters: [],
    status,
    timeLeft: levelOptions[lvl].timer || null,
  };
};
