import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import words from "@/data/words.json";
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

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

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
  // Only the game's own key: the Player Name in hangman-user must survive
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

// SAFETY: levelOptions is a Record<LevelKey, ...> literal, so its keys are exactly the LevelKey values
export const levels = Object.keys(levelOptions) as LevelKey[];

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

/**
 * Picks a random word whose length fits the level, from one category or all
 * of them when `cat` is "Random". Falls back to any word in the pool when no
 * word fits the length range.
 */
const getWord = (cat: string, lvl: LevelKey) => {
  // SAFETY: words.json maps each category name to an array of { word, hint } objects
  const lists = words as Record<string, WordsObjType[]>;

  const wordPool =
    cat === "Random" ? Object.values(lists).flat() : (lists[cat] ?? []);

  const [min, max] = wordLengths[lvl];

  const wordLvlSize = wordPool.filter(
    (w) => w.word.length >= min && w.word.length <= max,
  );

  return randomWord(wordLvlSize.length ? wordLvlSize : wordPool);
};

// 10 points per unique letter, multiplied by the level's word score
export const wordPoints = (word: string, level: LevelKey) =>
  new Set(word).size * 10 * wordScores[level];

// A streak above 1 multiplies the word's points
export const roundPoints = (word: string, level: LevelKey, streak: number) =>
  wordPoints(word, level) * Math.max(streak, 1);

export const endGame = () => {
  setDifficulty(null);
  setUnlockPowers(false);
  resetGame();
  setPage("home");
};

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

// A shield saves the life, a super shield saves the life, the streak and from the bomb
export const settleLoss = (shields: Shields, bomb = false) => {
  const { lives } = useUserStore.getState();

  if (lives === 0 || shields.superShield) return;

  setStreak(0);

  if (bomb) setLives(0);
  else if (!shields.shield) setLives(lives - 1);
};

// Wins the round with or without points, for powers that reveal the word
export const revealWord = (points = 0, streak = 0) => {
  const { round } = useGameStore.getState();

  setRound({
    guessedLetters: [...new Set([...round.guessedLetters, ...round.word])],
    status: "won",
  });
  settleWin(points, streak);
};

export const newRound = (cat: string, lvl: LevelKey) => ({
  ...getWord(cat, lvl),
  guessedLetters: [],
  status: "in-progress" as const,
  timeLeft: levelOptions[lvl].timer || null,
});
