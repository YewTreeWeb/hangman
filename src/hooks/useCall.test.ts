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

import { useCall, useFriendAvailable } from "./useCall";
import { AUTO_CLOSE_MS } from "./useRoundTimers";

beforeEach(() => {
  useUserStore.setState({ lives: 2, streak: 0, activePowers: [] });
});

afterEach(() => {
  mock.restore();
  jest.useRealTimers();
});

// Answers each Friend API request the way the server would
const fakeFriendApi = (
  start: () => Promise<Response>,
  message = async (_init?: RequestInit) =>
    Response.json({ reply: "It purrs." }),
) => {
  const requests: { path: string; init?: RequestInit }[] = [];

  const respond = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);

    requests.push({ path, init });

    if (path.endsWith("/start")) return start();

    if (path.endsWith("/message")) return message(init);

    if (path.endsWith("/activity")) return new Response(null, { status: 204 });

    if (path.endsWith("/status")) return Response.json({ available: true });

    return Response.json({ ended: true });
  };

  // Bun's fetch type also carries preconnect
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: fetch.preconnect }),
  );

  return requests;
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

  // What the Call dialog would have shown on every render
  const shown: { open: boolean; friend: string }[] = [];

  const hook = renderHook(() => {
    const call = useCall("easy");

    shown.push({ open: call.open, friend: call.friend });

    return call;
  });

  act(() => {
    void hook.result.current.startCall();
  });

  return { ...hook, shown };
};

test("a Call opens with the Friend's opening line and pauses the timer", async () => {
  fakeFriendApi(answered);

  const { result } = startCall();

  expect(useGameStore.getState().round.timerPaused).toBe(true);

  await waitFor(() => expect(result.current.open).toBe(true));
  expect(result.current.friend).toBe("Ellie");
  expect(result.current.transcript).toEqual([
    { from: "friend", text: "Hiya!" },
  ]);
});

test("the player's message and the Friend's reply join the transcript", async () => {
  fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  await act(() => result.current.send("Does it bark?"));

  expect(result.current.transcript).toEqual([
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

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));

  let delivered = true;
  await act(async () => {
    delivered = await result.current.send("Does it bark?");
  });

  expect(delivered).toBe(false);
  expect(result.current.transcript).toEqual([
    { from: "friend", text: "Hiya!" },
    { from: "player", text: "Does it bark?" },
    connectionLost,
  ]);
  expect(result.current.open).toBe(true);
  expect(result.current.waiting).toBe(false);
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

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  expect(result.current.waiting).toBe(false);

  let sent = Promise.resolve(true);
  act(() => {
    sent = result.current.send("Does it bark?");
  });

  expect(result.current.waiting).toBe(true);

  await act(async () => {
    reply(Response.json({ reply: "It purrs." }));
    await sent;
  });

  expect(result.current.waiting).toBe(false);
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
    void result.current.send("Does it bark?");
  });
  await act(async () => jest.advanceTimersByTime(45_000));

  expect(result.current.transcript.at(-1)).toEqual(connectionLost);
  expect(result.current.open).toBe(true);
  // The idle wait is paused while the Friend thinks, so this is no Hang-up
  expect(result.current.ended).toBe(false);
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

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));

  let sent = Promise.resolve(true);
  act(() => {
    sent = result.current.send("Does it bark?");
  });
  act(() => result.current.hangUp());

  await act(async () => {
    reply(Response.json({ reply: "It purrs." }));
    await sent;
  });

  expect(result.current.transcript.at(-1)?.text).toBe("Does it bark?");
  expect(result.current.waiting).toBe(false);
});

test("hanging up closes the Call, resumes the timer and keeps the Power used", async () => {
  const requests = fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  act(() => result.current.hangUp());

  expect(result.current.open).toBe(false);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
  expect(useUserStore.getState().activePowers).toEqual(["Phone a Friend"]);
  expect(requests.at(-1)?.path).toEndWith("/api/friend/hang-up");
});

test("hanging up before the Friend answers leaves the Power available", () => {
  fakeFriendApi(() => new Promise(() => {}));

  const { result } = startCall();

  act(() => result.current.hangUp());

  expect(result.current.open).toBe(false);
  expect(useUserStore.getState().activePowers).toEqual([]);
});

test("a Call that fails to connect shows No Answer and leaves the Power available", async () => {
  fakeFriendApi(async () =>
    Response.json({ error: "no-answer" }, { status: 503 }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.open).toBe(false));
  expect(result.current.noAnswer).toBe(true);
  expect(useUserStore.getState().activePowers).toEqual([]);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
});

test("the Friend's Hang-up line shows, then the Call closes and the timer resumes", async () => {
  fakeFriendApi(answered, async () =>
    Response.json({ reply: "Got to dash, bye!", hangUp: "limit" }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  jest.useFakeTimers();
  await act(() => result.current.send("One more hint?"));

  expect(result.current.transcript.at(-1)).toEqual({
    from: "friend",
    text: "Got to dash, bye!",
  });
  expect(result.current.open).toBe(true);
  expect(result.current.ended).toBe(true);

  act(() => jest.advanceTimersByTime(AUTO_CLOSE_MS));

  expect(result.current.open).toBe(false);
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

const ringing = { open: true, friend: "" };

test("a Call that fails straight away shows only No Answer, never Ringing", async () => {
  fakeFriendApi(async () =>
    Response.json({ error: "no-answer" }, { status: 503 }),
  );

  const { result, shown } = await startCallOnFakeTimers();

  act(() => jest.advanceTimersByTime(1000));

  expect(result.current.noAnswer).toBe(true);
  expect(shown.some(({ open }) => open)).toBe(false);
  expect(useUserStore.getState().activePowers).toEqual([]);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
});

test("a Friend who answers straight away opens the Call on their first line", async () => {
  fakeFriendApi(answered);

  const { result, shown } = await startCallOnFakeTimers();

  expect(result.current.open).toBe(true);
  expect(result.current.friend).toBe("Ellie");
  expect(shown).not.toContainEqual(ringing);
});

test("a Call that takes a moment to connect shows Ringing", async () => {
  fakeFriendApi(() => new Promise(() => {}));

  const { result } = await startCallOnFakeTimers();

  // The timer is paused from the start, before Ringing shows
  expect(useGameStore.getState().round.timerPaused).toBe(true);
  act(() => jest.advanceTimersByTime(399));
  expect(result.current.open).toBe(false);

  act(() => jest.advanceTimersByTime(1));
  expect(result.current).toMatchObject(ringing);
});

test("Phone a Friend pressed again while connecting doesn't start a second Call", async () => {
  const requests = fakeFriendApi(() => new Promise(() => {}));

  const { result } = await startCallOnFakeTimers();

  await act(async () => {
    void result.current.startCall();
  });

  expect(requests.filter(({ path }) => path.endsWith("/start"))).toHaveLength(
    1,
  );
});

test("the Friend hangs up after 45 seconds without a message", async () => {
  const requests = fakeFriendApi(answered);

  const { result } = await startCallOnFakeTimers();

  expect(result.current.friend).toBe("Ellie");
  act(() => jest.advanceTimersByTime(44_999));
  expect(result.current.transcript).toHaveLength(1);

  act(() => jest.advanceTimersByTime(1));
  expect(result.current.transcript.at(-1)?.from).toBe("friend");
  expect(requests.at(-1)?.path).toEndWith("/api/friend/hang-up");

  act(() => jest.advanceTimersByTime(AUTO_CLOSE_MS));
  expect(result.current.open).toBe(false);
  expect(useGameStore.getState().round.timerPaused).toBe(false);
});

test("sending a message restarts the 45-second wait", async () => {
  fakeFriendApi(answered);

  const { result } = await startCallOnFakeTimers();

  act(() => jest.advanceTimersByTime(30_000));
  await act(() => result.current.send("Does it bark?"));
  act(() => jest.advanceTimersByTime(30_000));

  expect(result.current.transcript).toHaveLength(3);
  expect(result.current.open).toBe(true);
});

test("the Friend doesn't hang up for idling while the player is speaking", async () => {
  fakeFriendApi(answered);

  const { result } = await startCallOnFakeTimers();

  act(() => result.current.setRecording(true));
  act(() => jest.advanceTimersByTime(60_000));

  expect(result.current.transcript).toHaveLength(1);

  act(() => result.current.setRecording(false));
  act(() => jest.advanceTimersByTime(45_000));

  expect(result.current.transcript.at(-1)?.from).toBe("friend");
  expect(result.current.transcript).toHaveLength(2);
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

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  jest.useFakeTimers();
  await act(() => result.current.send("One more hint?"));
  act(() => jest.advanceTimersByTime(AUTO_CLOSE_MS));

  expect(voice.paused).toEqual(["data:audio/mpeg;base64,Ynll"]);
});

test("the Friend's voice plays while their line is shown as text", async () => {
  const { played } = spyOnVoice();

  fakeFriendApi(answeredAloud);

  const { result } = startCall();

  await waitFor(() =>
    expect(played).toEqual(["data:audio/mpeg;base64,aGl5YQ=="]),
  );
  expect(result.current.transcript).toEqual([
    { from: "friend", text: "Hiya!" },
  ]);
});

test("the Friend API is sent JSON", async () => {
  const requests = fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  await act(() => result.current.send("Does it bark?"));

  const posts = requests.filter(({ init }) => init?.method === "POST");

  for (const { init } of posts)
    expect(new Headers(init?.headers).get("Content-Type")).toBe(
      "application/json",
    );
  expect(posts).toHaveLength(2);
});

test("the mic starting and stopping tells the server the player is active", async () => {
  const requests = fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  // The mic reports it isn't listening when it first appears
  act(() => result.current.setRecording(false));
  act(() => result.current.setRecording(true));
  act(() => result.current.setRecording(false));

  const activity = requests.filter(({ path }) =>
    path.endsWith("/api/friend/activity"),
  );

  expect(activity.map(({ init }) => init?.body)).toEqual([
    JSON.stringify({ callId: "call-1" }),
    JSON.stringify({ callId: "call-1" }),
  ]);
});

test("a Call the server no longer knows about ignores the mic's activity", async () => {
  fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, { status: 404 }),
  );
  await act(async () => result.current.setRecording(true));

  expect(result.current.open).toBe(true);
});

test("a notice from the game joins the transcript", async () => {
  fakeFriendApi(answered);

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  act(() => result.current.notice("Didn't catch that."));

  expect(result.current.transcript.at(-1)).toEqual({
    from: "notice",
    text: "Didn't catch that.",
  });
});

test("each answered message uses one of the Message Limit's 10", async () => {
  let lose = false;

  fakeFriendApi(answered, async () =>
    lose
      ? Response.json({ error: "connection-lost" }, { status: 503 })
      : Response.json({ reply: "It purrs." }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.friend).toBe("Ellie"));
  expect(result.current.messagesLeft).toBe(10);

  await act(() => result.current.send("Does it bark?"));
  expect(result.current.messagesLeft).toBe(9);

  lose = true;
  await act(() => result.current.send("Does it purr?"));
  // A lost message doesn't count towards the Message Limit
  expect(result.current.messagesLeft).toBe(9);
});

test("No Answer can be closed before it closes on its own", async () => {
  fakeFriendApi(async () =>
    Response.json({ error: "no-answer" }, { status: 503 }),
  );

  const { result } = startCall();

  await waitFor(() => expect(result.current.noAnswer).toBe(true));
  act(() => result.current.closeNoAnswer());

  expect(result.current.noAnswer).toBe(false);
});

// Answers only the status check, with the given body or failure
const friendStatus = (reply: () => Promise<Response>) => {
  const paths: string[] = [];

  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: RequestInfo | URL) => {
        paths.push(String(input));

        return reply();
      },
      { preconnect: fetch.preconnect },
    ),
  );

  return paths;
};

test("Phone a Friend is available once the server says it can work", async () => {
  const paths = friendStatus(async () => Response.json({ available: true }));

  const { result } = renderHook(() =>
    useFriendAvailable(useGameStore().round.word),
  );

  // Unknown until the server answers, so not offered yet
  expect(result.current).toBe(false);
  await waitFor(() => expect(result.current).toBe(true));
  expect(paths).toEqual(["/api/friend/status"]);
});

test("Phone a Friend isn't available when the server says it can't work", async () => {
  friendStatus(async () => Response.json({ available: false }));

  const { result } = renderHook(() =>
    useFriendAvailable(useGameStore().round.word),
  );

  await act(async () => {});

  expect(result.current).toBe(false);
});

test("Phone a Friend isn't available when the status check fails", async () => {
  friendStatus(async () => new Response(null, { status: 500 }));

  const { result } = renderHook(() =>
    useFriendAvailable(useGameStore().round.word),
  );

  await act(async () => {});

  expect(result.current).toBe(false);
});

test("each new word checks the status again", async () => {
  let available = true;
  const paths = friendStatus(async () => Response.json({ available }));

  const { result } = renderHook(() =>
    useFriendAvailable(useGameStore().round.word),
  );

  await waitFor(() => expect(result.current).toBe(true));

  available = false;
  act(() =>
    useGameStore.setState({
      round: { ...useGameStore.getState().round, word: "dog" },
    }),
  );

  await waitFor(() => expect(result.current).toBe(false));
  expect(paths).toHaveLength(2);
});
