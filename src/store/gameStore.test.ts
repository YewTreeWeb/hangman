import { expect, test } from "bun:test";

import { resetGame } from "@/lib/utils";

import { useGameStore } from "./gameStore";

test("a reset round holds only the fields a round declares", () => {
  useGameStore.setState(useGameStore.getInitialState(), true);
  useGameStore
    .getState()
    .setRound({ guessedLetters: ["h", "x"], status: "lost" });
  resetGame();

  expect(useGameStore.getState().round).toStrictEqual({
    word: "hello",
    hint: "",
    guessedLetters: [],
    status: "in-progress",
    timeLeft: null,
    timerSpeed: null,
    timerPaused: false,
    revealedSlots: 0,
  });
});
