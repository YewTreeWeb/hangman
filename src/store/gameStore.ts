import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { RoundStatus } from "@/lib/guess";
import { isPlayerName } from "@/lib/scoresApi";
import type { GamePageProps, LevelKey } from "@/types/game-types";

type MatchTypes = {
  mode: "single" | "multi";
  players: number;
  currentPlayer: number;
  jail: boolean;
  roundNumber: number;
};

type RoundTypes = {
  word: string;
  hint: string;
  guessedLetters: string[];
  status: RoundStatus;
  timeLeft: number | null;
  timerSpeed: number | null;
  timerPaused: boolean;
  revealedSlots: number;
};

type RecordTypes = {
  highScores: number;
  bestStreak: {
    player?: string | number;
    streak: number | null;
  };
};

type GameState = {
  page: GamePageProps;
  difficulty: LevelKey | null;
  category: string | "Random";
  match: MatchTypes;
  round: RoundTypes;
  record: RecordTypes | null;
  unlockPowers?: boolean;
  setPage: (page: GamePageProps) => void;
  setDifficulty: (level: LevelKey | null) => void;
  setCategory: (category: string) => void;
  setMatch: (match: Partial<MatchTypes>) => void;
  setRound: (round: Partial<RoundTypes>) => void;
  setRecord: (record: RecordTypes) => void;
  setUnlockPowers: (powers: boolean) => void;
};

type UserState = {
  name: string;
  claimedName: string;
  unsaved: boolean;
  score: number;
  lives: number;
  solved: number;
  activePowers: string[];
  streak: number;
  earned: number;
  setName: (name: string) => void;
  setClaimedName: (claimedName: string) => void;
  setUnsaved: (unsaved: boolean) => void;
  setScore: (score: number) => void;
  setLives: (lives: number) => void;
  setSolved: (solved: number) => void;
  setActivePowers: (powers: string[]) => void;
  cancelPower: (power: string) => void;
  setStreak: (streak: number) => void;
  setEarned: (earned: number) => void;
};

export const useGameStore = create<GameState>()(
  persist(
    (set) => ({
      page: "home",
      difficulty: null,
      category: "Random",
      unlockPowers: false,
      match: {
        mode: "single",
        players: 1,
        currentPlayer: 1,
        jail: false,
        roundNumber: 1,
      },
      round: {
        word: "hello",
        hint: "",
        guessedLetters: [],
        status: "in-progress",
        timeLeft: null,
        timerSpeed: null,
        timerPaused: false,
        revealedSlots: 0,
      },
      record: null,
      setPage: (page) => set({ page }),
      setDifficulty: (level) => set({ difficulty: level }),
      setCategory: (category) => set({ category }),
      setMatch: (match) => set((s) => ({ match: { ...s.match, ...match } })),
      setRound: (round) => set((s) => ({ round: { ...s.round, ...round } })),
      setRecord: (record) => set({ record }),
      setUnlockPowers: (unlockPowers) => set({ unlockPowers }),
    }),
    {
      name: "hangman",
      version: 2,
      migrate: () => ({}),
      partialize: (s) => ({
        difficulty: s.difficulty,
        record: s.record,
      }),
    },
  ),
);

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      name: "",
      claimedName: "",
      unsaved: false,
      score: 0,
      lives: 3,
      solved: 0,
      activePowers: [],
      streak: 0,
      earned: 0,
      setActivePowers: (powers) => set({ activePowers: powers }),
      cancelPower: (power) =>
        set((s) => {
          const index = s.activePowers.indexOf(power);

          return index === -1
            ? s
            : { activePowers: s.activePowers.toSpliced(index, 1) };
        }),
      setName: (name) => set({ name: isPlayerName(name) ? name : "" }),
      setClaimedName: (claimedName) => set({ claimedName }),
      setUnsaved: (unsaved) => set({ unsaved }),
      setScore: (score) => set({ score }),
      setLives: (lives) => set({ lives }),
      setSolved: (solved) => set({ solved }),
      setStreak: (streak) => set({ streak }),
      setEarned: (earned) => set({ earned }),
    }),
    {
      name: "hangman-user",
      partialize: (s) => ({ name: s.name }),
    },
  ),
);
