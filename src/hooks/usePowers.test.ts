import {
  afterEach,
  beforeEach,
  expect,
  jest,
  mock,
  spyOn,
  test,
} from "bun:test";

import { act, renderHook, waitFor } from "@testing-library/react";

import { useGameStore, useUserStore } from "@/store/gameStore";

import { usePowers } from "./usePowers";

const special = (
  result: { current: ReturnType<typeof usePowers> },
  name: string,
) => {
  const power = result.current.specialPowers.find((p) => p.name === name);

  if (!power) throw new Error(`No special power named ${name}`);

  return power;
};

beforeEach(() => {
  useGameStore.setState({ unlockPowers: false });
  useUserStore.setState({ lives: 2, streak: 0, activePowers: [] });
});

afterEach(() => {
  mock.restore();
  jest.useRealTimers();
});

test("blue potion heals one life on easy", () => {
  const { result } = renderHook(() => usePowers("easy"));

  act(() => special(result, "Blue Potion").onUse());

  expect(useUserStore.getState().lives).toBe(3);
  expect(result.current.failedPower).toBe(false);
});

test("red potion heals up to max lives and marks the extra life", () => {
  spyOn(Math, "random").mockReturnValue(0.99);
  const { result } = renderHook(() => usePowers("hard"));

  act(() => special(result, "Red Potion").onUse());

  expect(useUserStore.getState().lives).toBe(3);
  expect(result.current.extraLife).toBe(true);
});

test("red potion at one life heals to max lives, blue potion heals one", () => {
  spyOn(Math, "random").mockReturnValue(0.99);
  useUserStore.setState({ lives: 1 });
  const { result } = renderHook(() => usePowers("hard"));

  act(() => special(result, "Red Potion").onUse());
  expect(useUserStore.getState().lives).toBe(3);

  act(() => useUserStore.setState({ lives: 1 }));
  act(() => special(result, "Blue Potion").onUse());
  expect(useUserStore.getState().lives).toBe(2);
});

test("potions can fail on hard levels", () => {
  spyOn(Math, "random").mockReturnValue(0);
  const { result } = renderHook(() => usePowers("hard"));

  act(() => special(result, "Blue Potion").onUse());

  expect(useUserStore.getState().lives).toBe(2);
  expect(result.current.failedPower).toBe(true);

  act(() => result.current.closeFailedPower());
  expect(result.current.failedPower).toBe(false);
});

test("a failed red potion poisons the player", () => {
  spyOn(Math, "random").mockReturnValue(0);
  const { result } = renderHook(() => usePowers("hard"));

  act(() => special(result, "Red Potion").onUse());

  expect(result.current.poisoned).toBe(true);
  expect(result.current.failedPower).toBe(true);
});

test("revival opens the restore dialog and frees the chosen power", () => {
  useUserStore.setState({ activePowers: ["Clue", "Skip"] });
  const { result } = renderHook(() => usePowers("easy"));

  act(() => special(result, "Revival").onUse());
  expect(result.current.reviving).toBe(true);

  act(() => result.current.reviveUsedPower("Clue"));
  expect(result.current.reviving).toBe(false);
  expect(useUserStore.getState().activePowers).toEqual(["Skip"]);
});

test("the first magic star unlocks powers, the next keeps the hint shown", () => {
  useGameStore.setState({ difficulty: "easy" });
  const { result } = renderHook(() => usePowers("easy"));

  act(() => special(result, "Magic Star").onUse());
  expect(useGameStore.getState().unlockPowers).toBe(true);
  expect(result.current.alwaysShowClue).toBe(false);
  expect(useUserStore.getState().streak).toBe(50);

  act(() => special(result, "Magic Star").onUse());
  expect(result.current.alwaysShowClue).toBe(true);
  expect(result.current.showClue).toBe(true);
  expect(useGameStore.getState().round.status).toBe("won");
  expect(useUserStore.getState().streak).toBe(100);
});

test("a super shield survives a won round but not a lost one", () => {
  const { result } = renderHook(() => usePowers("easy"));

  act(() => special(result, "Super Shield").onUse());
  expect(result.current.shieldKind).toBe("super");

  act(() => result.current.resetPowers(false));
  expect(result.current.shieldKind).toBe("super");

  act(() => result.current.resetPowers(true));
  expect(result.current.shieldKind).toBe("none");
});

test("cancelling a reveal frees the Reveal power", () => {
  useUserStore.setState({ activePowers: ["Reveal"] });
  const { result } = renderHook(() => usePowers("easy"));

  act(() => result.current.cancelReveal());

  expect(useUserStore.getState().activePowers).toEqual([]);
});

test("special powers won are spent on use", () => {
  const { result } = renderHook(() => usePowers("executioner"));

  act(() => result.current.addWonPower("Super Zap", 1));
  expect(result.current.rollBlocked).toBe(true);

  act(() => result.current.useSpecialPower(special(result, "Super Zap")));
  expect(result.current.wonPowers["Super Zap"]).toBe(0);
  expect(result.current.zapped).toHaveLength(10);
  expect(result.current.rollBlocked).toBe(false);
});

const startBombRound = () => {
  useGameStore.setState({
    difficulty: "easy",
    round: {
      ...useGameStore.getState().round,
      word: "cat",
      guessedLetters: [],
      status: "in-progress",
    },
  });
  useUserStore.setState({
    score: 0,
    streak: 2,
    lives: 3,
    activePowers: ["Bomb"],
  });
};

test("cancelling the bomb gives it back", () => {
  startBombRound();
  const { result } = renderHook(() => usePowers("easy"));

  act(() => special(result, "Bomb").onUse());
  expect(result.current.bombArmed).toBe(true);

  act(() => result.current.cancelBomb());

  expect(result.current.bombArmed).toBe(false);
  expect(result.current.wonPowers.Bomb).toBe(1);
  expect(useUserStore.getState().activePowers).toEqual([]);
});

test("a winning bomb reveals the word with 1,000 bonus points", () => {
  startBombRound();
  const { result } = renderHook(() => usePowers("easy"));

  act(() => result.current.detonateBomb(true));

  expect(useGameStore.getState().round.status).toBe("won");
  expect(useUserStore.getState().score).toBe(1060);
  expect(useUserStore.getState().streak).toBe(2);
});

test("a losing bomb takes every life and loses the round", () => {
  startBombRound();
  const { result } = renderHook(() => usePowers("easy"));

  act(() => result.current.detonateBomb(false));

  expect(useUserStore.getState().lives).toBe(0);
  expect(useGameStore.getState().round.status).toBe("lost");
  expect(result.current.bombed).toBe(true);
});

test("a super shield survives a losing bomb", () => {
  startBombRound();
  useGameStore.setState({ page: "game" });
  const { result } = renderHook(() => usePowers("easy"));

  act(() => special(result, "Super Shield").onUse());
  act(() => result.current.detonateBomb(false));

  expect(useUserStore.getState().lives).toBe(3);
  expect(useGameStore.getState().round.status).toBe("in-progress");
  expect(result.current.bombed).toBe(false);
});

const phoneAFriend = (result: { current: ReturnType<typeof usePowers> }) => {
  const power = result.current.powers.find((p) => p.name === "Phone a Friend");

  if (!power) throw new Error("Phone a Friend is not available");

  return power;
};

// A Call can work, and the Friend answers every request
const friendAnswers = () =>
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: RequestInfo | URL) =>
        String(input).endsWith("/status")
          ? Response.json({ available: true })
          : Response.json({
              callId: "call-1",
              friend: "Ellie",
              reply: "Hiya!",
            }),
      { preconnect: fetch.preconnect },
    ),
  );

const offered = (result: { current: ReturnType<typeof usePowers> }) =>
  result.current.powers.some((p) => p.name === "Phone a Friend");

test("Phone a Friend opens a Call", async () => {
  friendAnswers();
  // The power button marks the power used before it runs
  useUserStore.setState({ activePowers: ["Phone a Friend"] });

  const { result } = renderHook(() => usePowers("easy"));

  await waitFor(() => expect(offered(result)).toBe(true));
  act(() => {
    phoneAFriend(result).onUse();
  });

  await waitFor(() => expect(result.current.call.open).toBe(true));
  expect(result.current.call.friend).toBe("Ellie");
});

test("Revival restores Phone a Friend after a Call", async () => {
  friendAnswers();
  useUserStore.setState({ activePowers: ["Phone a Friend"] });

  const { result } = renderHook(() => usePowers("easy"));

  await waitFor(() => expect(offered(result)).toBe(true));
  act(() => {
    phoneAFriend(result).onUse();
  });
  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  act(() => result.current.call.hangUp());
  act(() => result.current.reviveUsedPower("Phone a Friend"));

  expect(useUserStore.getState().activePowers).toEqual([]);
});

test("Phone a Friend isn't offered when a Call can't work", async () => {
  spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({ available: false }),
  );

  const { result } = renderHook(() => usePowers("easy"));

  await act(async () => {});

  expect(offered(result)).toBe(false);
});
