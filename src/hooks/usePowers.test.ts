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
import type { CallLine } from "@/types/game-types";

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

test("red potion adds two lives and marks the extra life", () => {
  const { result } = renderHook(() => usePowers("medium"));

  act(() => special(result, "Red Potion").onUse());

  expect(useUserStore.getState().lives).toBe(4);
  expect(result.current.extraLife).toBe(true);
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

// Answers each Friend API request the way the server would
const fakeFriendApi = (
  start: () => Promise<Response>,
  message = async (_init?: RequestInit) =>
    Response.json({ reply: "It purrs." }),
) => {
  const paths: string[] = [];

  const respond = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);

    paths.push(path);

    if (path.endsWith("/start")) return start();

    if (path.endsWith("/message")) return message(init);

    return Response.json({ ended: true });
  };

  // Bun's fetch type also carries preconnect
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: fetch.preconnect }),
  );

  return paths;
};

const answered = async () =>
  Response.json({ callId: "call-1", friend: "Ellie", reply: "Hiya!" });

const startCall = () => {
  useGameStore.setState({
    category: "Animals",
    round: {
      ...useGameStore.getState().round,
      word: "cat",
      timerPaused: false,
    },
  });
  // The power button marks the power used before it runs
  useUserStore.setState({ activePowers: ["Phone a Friend"] });

  const hook = renderHook(() => usePowers("easy"));

  act(() => {
    phoneAFriend(hook.result).onUse();
  });

  return hook;
};

test("Phone a Friend opens a Call with the Friend's opening line and pauses the timer", async () => {
  fakeFriendApi(answered);

  const { result } = startCall();

  expect(result.current.call.open).toBe(true);
  expect(useGameStore.getState().round.timerPaused).toBe(true);

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  expect(result.current.call.transcript).toEqual([
    { from: "friend", text: "Hiya!" },
  ]);
});

test("the player's message and the Friend's reply join the transcript", async () => {
  fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  await act(() => result.current.sendCallMessage("Does it bark?"));

  expect(result.current.call.transcript).toEqual([
    { from: "friend", text: "Hiya!" },
    { from: "player", text: "Does it bark?" },
    { from: "friend", text: "It purrs." },
  ]);
});

const connectionLost: CallLine = {
  from: "notice",
  text: "Connection lost. Try sending that again.",
};

test("a reply that doesn't arrive shows Connection lost and the Call stays open", async () => {
  fakeFriendApi(answered, async () =>
    Response.json({ error: "connection-lost" }, { status: 503 }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  await act(() => result.current.sendCallMessage("Does it bark?"));

  expect(result.current.call.transcript).toEqual([
    { from: "friend", text: "Hiya!" },
    { from: "player", text: "Does it bark?" },
    connectionLost,
  ]);
  expect(result.current.call.open).toBe(true);
  expect(result.current.call.waiting).toBe(false);
});

test("the Call is waiting from the player's message until the Friend replies", async () => {
  let reply = (_res: Response) => {};

  fakeFriendApi(
    answered,
    () =>
      new Promise((resolve) => {
        reply = resolve;
      }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  expect(result.current.call.waiting).toBe(false);

  let sent = Promise.resolve();
  act(() => {
    sent = result.current.sendCallMessage("Does it bark?");
  });

  expect(result.current.call.waiting).toBe(true);

  await act(async () => {
    reply(Response.json({ reply: "It purrs." }));
    await sent;
  });

  expect(result.current.call.waiting).toBe(false);
});

// Answers the start, then never answers a message until its signal aborts
const messagesNeverAnswered = () =>
  fakeFriendApi(answered, (init?: RequestInit) => {
    const signal = init?.signal;

    return new Promise((_resolve, reject) =>
      signal?.addEventListener("abort", () => reject(signal.reason)),
    );
  });

test("a reply that takes 45 seconds is given up on as Connection lost, not an idle Hang-up", async () => {
  messagesNeverAnswered();

  const { result } = await startCallOnFakeTimers();

  act(() => {
    void result.current.sendCallMessage("Does it bark?");
  });
  await act(async () => jest.advanceTimersByTime(45_000));

  expect(result.current.call.transcript.at(-1)).toEqual(connectionLost);
  expect(result.current.call.open).toBe(true);
  // The idle wait is paused while the Friend thinks, so this is no Hang-up
  expect(result.current.call.ended).toBe(false);
});

test("a reply that lands after the player hangs up is ignored", async () => {
  let reply = (_res: Response) => {};

  fakeFriendApi(
    answered,
    () =>
      new Promise((resolve) => {
        reply = resolve;
      }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));

  let sent = Promise.resolve();
  act(() => {
    sent = result.current.sendCallMessage("Does it bark?");
  });
  act(() => result.current.hangUp());

  await act(async () => {
    reply(Response.json({ reply: "It purrs." }));
    await sent;
  });

  expect(result.current.call.transcript.at(-1)?.text).toBe("Does it bark?");
  expect(result.current.call.waiting).toBe(false);
});

test("hanging up closes the Call, resumes the timer and keeps the Power used", async () => {
  const paths = fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  act(() => result.current.hangUp());

  expect(result.current.call.open).toBe(false);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
  expect(useUserStore.getState().activePowers).toEqual(["Phone a Friend"]);
  expect(paths.at(-1)).toEndWith("/api/friend/hang-up");
});

test("hanging up before the Friend answers leaves the Power available", () => {
  fakeFriendApi(() => new Promise(() => {}));

  const { result } = startCall();

  act(() => result.current.hangUp());

  expect(result.current.call.open).toBe(false);
  expect(useUserStore.getState().activePowers).toEqual([]);
});

test("a Call that fails to connect shows No Answer and leaves the Power available", async () => {
  fakeFriendApi(async () =>
    Response.json({ error: "no-answer" }, { status: 503 }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.open).toBe(false));
  expect(result.current.call.noAnswer).toBe(true);
  expect(useUserStore.getState().activePowers).toEqual([]);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
});

test("the Friend's Hang-up line shows, then the Call closes and the timer resumes", async () => {
  fakeFriendApi(answered, async () =>
    Response.json({ reply: "Got to dash, bye!", hangUp: "limit" }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  jest.useFakeTimers();
  await act(() => result.current.sendCallMessage("One more hint?"));

  expect(result.current.call.transcript.at(-1)).toEqual({
    from: "friend",
    text: "Got to dash, bye!",
  });
  expect(result.current.call.open).toBe(true);
  expect(result.current.call.ended).toBe(true);

  act(() => jest.advanceTimersByTime(3000));

  expect(result.current.call.open).toBe(false);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
  expect(useUserStore.getState().activePowers).toEqual(["Phone a Friend"]);
});

// waitFor polls on timers, so with fake timers flush the answer through act
const startCallOnFakeTimers = async () => {
  jest.useFakeTimers();

  const hook = startCall();

  await act(async () => {});

  return hook;
};

test("the Friend hangs up after 45 seconds without a message", async () => {
  const paths = fakeFriendApi(answered);

  const { result } = await startCallOnFakeTimers();

  expect(result.current.call.friend).toBe("Ellie");
  act(() => jest.advanceTimersByTime(44_999));
  expect(result.current.call.transcript).toHaveLength(1);

  act(() => jest.advanceTimersByTime(1));
  expect(result.current.call.transcript.at(-1)?.from).toBe("friend");
  expect(paths.at(-1)).toEndWith("/api/friend/hang-up");

  act(() => jest.advanceTimersByTime(3000));
  expect(result.current.call.open).toBe(false);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
});

test("sending a message restarts the 45-second wait", async () => {
  fakeFriendApi(answered);

  const { result } = await startCallOnFakeTimers();

  act(() => jest.advanceTimersByTime(30_000));
  await act(() => result.current.sendCallMessage("Does it bark?"));
  act(() => jest.advanceTimersByTime(30_000));

  expect(result.current.call.transcript).toHaveLength(3);
  expect(result.current.call.open).toBe(true);
});

test("the Friend doesn't hang up for idling while the player is speaking", async () => {
  fakeFriendApi(answered);

  const { result } = await startCallOnFakeTimers();

  act(() => result.current.setCallRecording(true));
  act(() => jest.advanceTimersByTime(60_000));

  expect(result.current.call.transcript).toHaveLength(1);

  act(() => result.current.setCallRecording(false));
  act(() => jest.advanceTimersByTime(45_000));

  expect(result.current.call.transcript.at(-1)?.from).toBe("friend");
  expect(result.current.call.transcript).toHaveLength(2);
});

test("Revival restores Phone a Friend after a Call", async () => {
  fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  act(() => result.current.hangUp());
  act(() => result.current.reviveUsedPower("Phone a Friend"));

  expect(useUserStore.getState().activePowers).toEqual([]);
});

// Records each voice line played and paused
const spyOnVoice = () => {
  const played: string[] = [];
  const paused: string[] = [];

  spyOn(HTMLMediaElement.prototype, "play").mockImplementation(async function (
    this: HTMLMediaElement,
  ) {
    played.push(this.src);
  });
  spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    paused.push(this.src);
  });

  return { played, paused };
};

const answeredAloud = async () =>
  Response.json({
    callId: "call-1",
    friend: "Ellie",
    reply: "Hiya!",
    audio: "data:audio/mpeg;base64,aGl5YQ==",
  });

test("the Friend stops talking when the player hangs up", async () => {
  const voice = spyOnVoice();

  fakeFriendApi(answeredAloud);

  const { result } = startCall();

  await waitFor(() => expect(voice.played).toHaveLength(1));
  act(() => result.current.hangUp());

  expect(voice.paused).toEqual(voice.played);
});

test("the Friend stops talking when the game closes mid-Call", async () => {
  const voice = spyOnVoice();

  fakeFriendApi(answeredAloud);

  const { unmount } = startCall();

  await waitFor(() => expect(voice.played).toHaveLength(1));
  unmount();

  expect(voice.paused).toEqual(voice.played);
});

test("the Friend's voice stops once their own Hang-up closes the Call", async () => {
  const voice = spyOnVoice();

  fakeFriendApi(answered, async () =>
    Response.json({
      reply: "Got to dash, bye!",
      audio: "data:audio/mpeg;base64,Ynll",
      hangUp: "limit",
    }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.call.friend).toBe("Ellie"));
  jest.useFakeTimers();
  await act(() => result.current.sendCallMessage("One more hint?"));
  act(() => jest.advanceTimersByTime(3000));

  expect(voice.paused).toEqual(["data:audio/mpeg;base64,Ynll"]);
});

test("the Friend's voice plays while their line is shown as text", async () => {
  const { played } = spyOnVoice();

  fakeFriendApi(answeredAloud);

  const { result } = startCall();

  await waitFor(() =>
    expect(played).toEqual(["data:audio/mpeg;base64,aGl5YQ=="]),
  );
  expect(result.current.call.transcript).toEqual([
    { from: "friend", text: "Hiya!" },
  ]);
});
