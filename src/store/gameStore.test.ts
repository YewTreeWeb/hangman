// @vitest-environment happy-dom

import { expect, test } from "bun:test";

import { resetGame } from "@/lib/utils";

import { useGameStore, useUserStore } from "./gameStore";

test("a valid Player Name is persisted, and nothing else about the player", () => {
  useUserStore.getState().setScore(70);
  useUserStore.getState().setName("Mat_1");

  expect(JSON.parse(localStorage.getItem("hangman-user") ?? "{}")).toEqual({
    state: { name: "Mat_1" },
    version: 0,
  });
});

test("a name that breaks the naming rule is never stored", () => {
  useUserStore.getState().setName("Mat");
  useUserStore.getState().setName("no spaces");

  expect(useUserStore.getState().name).toBe("");
});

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

test("an unsaved game is neither persisted nor cleared by a reset", () => {
  useUserStore.getState().setName("Mat_1");
  useUserStore.getState().setUnsaved(true);
  resetGame();

  expect(useUserStore.getState().unsaved).toBe(true);
  expect(JSON.parse(localStorage.getItem("hangman-user") ?? "{}")).toEqual({
    state: { name: "Mat_1" },
    version: 0,
  });
  useUserStore.getState().setUnsaved(false);
});
