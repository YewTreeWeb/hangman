import {
  afterEach,
  beforeEach,
  expect,
  jest,
  mock,
  spyOn,
  test,
} from "bun:test";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import { TooltipProvider } from "@/components/ui/tooltip";
import { AUTO_CLOSE_MS } from "@/hooks/useRoundTimers";
import { SCORES_PATH } from "@/lib/scoresApi";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type { LevelKey } from "@/types/game-types";

import { GamePage } from "./GamePage";

beforeEach(() => {
  useGameStore.setState({
    difficulty: "easy",
    category: "Animals",
    unlockPowers: false,
    round: {
      ...useGameStore.getState().round,
      word: "cat",
      hint: "Purrs",
      guessedLetters: [],
      status: "in-progress",
      timeLeft: null,
    },
  });
  useUserStore.setState({ score: 0, streak: 0, lives: 3, activePowers: [] });
});

type GameAuth = Pick<AuthContextProps, "isAuthenticated" | "user">;

const guest: GameAuth = { isAuthenticated: false, user: null };

const renderGame = (difficulty: LevelKey = "easy", auth = guest) =>
  render(
    // SAFETY: the game only reads isAuthenticated and the user's access token until a header button is pressed
    <AuthContext.Provider value={auth as AuthContextProps}>
      <TooltipProvider>
        <GamePage difficulty={difficulty} />
      </TooltipProvider>
    </AuthContext.Provider>,
  );

const press = (letter: string) =>
  fireEvent.click(screen.getByRole("button", { name: letter }));

test("winning a round scores it and loads the next word", () => {
  jest.useFakeTimers();
  renderGame();

  expect(screen.getByText("Worth 30 points")).toBeDefined();

  for (const letter of "cat") press(letter);

  expect(screen.getByText("You won!")).toBeDefined();
  expect(screen.getByText("You earned 30 points.")).toBeDefined();
  expect(useUserStore.getState().score).toBe(30);

  act(() => jest.advanceTimersByTime(4000));
  expect(useGameStore.getState().round.status).toBe("in-progress");
  expect(useGameStore.getState().round.guessedLetters).toEqual([]);
});

test("losing a round shows the word and costs a life", () => {
  renderGame();

  for (const letter of "bdefghijklm") press(letter);

  expect(screen.getByText("Hanged!")).toBeDefined();
  expect(useUserStore.getState().lives).toBe(2);
});

test("the clue power shows the hint", () => {
  renderGame();

  expect(screen.queryByText("Purrs")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Clue/ }));
  expect(screen.getByText("Purrs")).toBeDefined();
});

test("the shield power shows its dialog and saves a life", () => {
  jest.useFakeTimers();
  renderGame();

  fireEvent.click(screen.getByRole("button", { name: /Shield/ }));
  expect(
    screen.getByText("You have activated your shield. Protection awaits you."),
  ).toBeDefined();

  act(() => jest.advanceTimersByTime(AUTO_CLOSE_MS));

  for (const letter of "bdefghijklm") press(letter);

  expect(screen.getByText("You were saved!")).toBeDefined();
  expect(useUserStore.getState().lives).toBe(3);
});

afterEach(() => {
  mock.restore();
});

test("Phone a Friend that can't connect shows No Answer without flashing the Call", async () => {
  // Phone a Friend is offered, then the Call fails to connect
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: RequestInfo | URL) =>
        String(input).endsWith("/status")
          ? Response.json({ available: true })
          : Response.json({ error: "no-answer" }, { status: 503 }),
      { preconnect: fetch.preconnect },
    ),
  );
  jest.useFakeTimers();
  renderGame();
  // Only offered once the status check says a Call can work
  await act(async () => {});

  // Records whether the Call dialog was ever on screen
  let rang = false;

  const watcher = new MutationObserver(() => {
    rang ||= screen.queryByText("Ringing…") !== null;
  });

  watcher.observe(document.body, { childList: true, subtree: true });
  fireEvent.click(screen.getByRole("button", { name: /Phone a Friend/ }));
  await act(async () => {});
  act(() => jest.advanceTimersByTime(1000));
  watcher.disconnect();

  expect(screen.getByText("No Answer")).toBeDefined();
  expect(rang).toBe(false);
});

test("running out of time loses the round and a life", () => {
  jest.useFakeTimers();
  useGameStore.setState((s) => ({ round: { ...s.round, timeLeft: 2 } }));

  renderGame("medium");

  act(() => jest.advanceTimersByTime(2000));

  expect(useGameStore.getState().round.status).toBe("lost");
  expect(useUserStore.getState().lives).toBe(2);
});

// Every request the game sends to the scores API
const watchSaves = () => {
  const fetches = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(async () => new Response(null, { status: 204 }), {
      preconnect: fetch.preconnect,
    }),
  );

  return () =>
    fetches.mock.calls.filter(([input]) => String(input) === SCORES_PATH);
};

// Lets a save finish getting the player's token
const settle = () => act(async () => {});

// Starts on the last life, then guesses wrong until the game is over
const loseLastLife = () => {
  useUserStore.setState({ lives: 1, score: 90 });

  return () => {
    for (const letter of "bdefghijklm") press(letter);
  };
};

test("game over saves a signed-in player's score once", async () => {
  const saves = watchSaves();
  const lose = loseLastLife();
  renderGame("easy", {
    isAuthenticated: true,
    // SAFETY: the game only reads the user's access token
    user: { access_token: "player-token" } as AuthContextProps["user"],
  });

  lose();

  expect(
    screen.getByText("You have died! Better luck next time."),
  ).toBeDefined();
  await settle();
  expect(saves()).toHaveLength(1);
  expect(JSON.parse(String(saves()[0]?.[1]?.body))).toEqual({ score: 90 });
});

test("game over saves nothing for a guest", async () => {
  const saves = watchSaves();
  const lose = loseLastLife();
  renderGame();

  lose();

  expect(
    screen.getByText("You have died! Better luck next time."),
  ).toBeDefined();
  await settle();
  expect(saves()).toHaveLength(0);
});

test("a poison that takes the last life ends the game even when the round is won", async () => {
  jest.useFakeTimers();
  const saves = watchSaves();
  useUserStore.setState({ lives: 1, score: 90 });
  renderGame("easy", {
    isAuthenticated: true,
    // SAFETY: the game only reads the user's access token
    user: { access_token: "player-token" } as AuthContextProps["user"],
  });

  for (const letter of "cat") press(letter);
  // The red potion's poison lands after the round is won
  act(() => useUserStore.setState({ lives: 0 }));
  act(() => jest.advanceTimersByTime(4000));

  expect(screen.getByRole("button", { name: "Main Menu" })).toBeDefined();
  expect(useGameStore.getState().round.status).toBe("won");
  await settle();
  expect(saves()).toHaveLength(1);
});
