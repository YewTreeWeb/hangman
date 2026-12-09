import { afterEach, expect, mock, spyOn, test } from "bun:test";

import {
  type ChatMessage,
  fishTts,
  friendHandler,
  memoryCallStore,
  type TtsClient,
} from "./friend";

afterEach(() => mock.restore());

// Replies with a numbered line so each test can tell replies apart
const fakeChat = () => {
  const seen: ChatMessage[][] = [];

  return {
    seen,
    chat: async (messages: ChatMessage[]) => {
      seen.push(messages);

      return `Friend line ${seen.length}`;
    },
  };
};

// Speaks each line as its text bytes, tagged with the voice id
const fakeTts = {
  synthesise: async (text: string, voice: string) =>
    new TextEncoder().encode(`${voice}:${text}`),
};

const brokenTts = {
  synthesise: async () => {
    throw new Error("Fish Audio is down");
  },
};

const audioOf = (voice: string, text: string) =>
  `data:audio/mpeg;base64,${btoa(`${voice}:${text}`)}`;

const setup = (random = 0, tts: TtsClient = fakeTts) => {
  const chat = fakeChat();

  const handle = friendHandler({
    chat,
    tts,
    store: memoryCallStore(),
    now: () => 1_000,
    random: () => random,
  });

  const post = (path: string, body: Record<string, string>) =>
    handle(
      new Request(`http://localhost/api/friend/${path}`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    );

  const startCall = async () => {
    const res = await post("start", {
      word: "cat",
      category: "Animals",
      difficulty: "easy",
    });

    return { res, body: await res.json() };
  };

  return { chat, post, startCall };
};

test("starting a Call returns a Friend from the voice list and their opening line", async () => {
  const { startCall } = setup(0);

  const { res, body } = await startCall();

  expect(res.status).toBe(200);
  expect(body.friend).toBe("Ellie");
  expect(body.reply).toBe("Friend line 1");
  expect(body.callId).toBeString();
});

test("the random source picks the Friend", async () => {
  const { startCall } = setup(0.99);

  const { body } = await startCall();

  expect(body.friend).toBe("Oscar");
});

test("the player's message gets a reply from the chat model", async () => {
  const { post, startCall } = setup();
  const { body } = await startCall();

  const res = await post("message", { callId: body.callId, text: "Hint?" });

  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ reply: "Friend line 2" });
});

test("the chat model sees the conversation so far", async () => {
  const { chat, post, startCall } = setup();
  const { body } = await startCall();

  await post("message", { callId: body.callId, text: "Hint?" });

  const history = chat.seen[1]?.map((m) => m.content) ?? [];
  expect(history).toContain("Friend line 1");
  expect(history.at(-1)).toBe("Hint?");
});

test("a message to a hung-up Call is refused", async () => {
  const { post, startCall } = setup();
  const { body } = await startCall();

  const hangUp = await post("hang-up", { callId: body.callId });
  const res = await post("message", { callId: body.callId, text: "Hello?" });

  expect(hangUp.status).toBe(200);
  expect(res.status).toBe(404);
});

test("a message to an unknown Call is refused", async () => {
  const { post } = setup();

  const res = await post("message", { callId: "nope", text: "Hello?" });

  expect(res.status).toBe(404);
});

test("a start request without a word is rejected", async () => {
  const { post } = setup();

  const res = await post("start", { category: "Animals" });

  expect(res.status).toBe(400);
});

test("an empty message is rejected", async () => {
  const { post, startCall } = setup();
  const { body } = await startCall();

  const res = await post("message", { callId: body.callId, text: "" });

  expect(res.status).toBe(400);
});

test("No Answer when the chat model can't be reached at Call start", async () => {
  const { chat, startCall } = setup();

  chat.chat = async () => {
    throw new Error("connection refused");
  };

  const { res, body } = await startCall();

  expect(res.status).toBe(503);
  expect(body).toEqual({ error: "no-answer" });
});

test("an unknown operation is not found", async () => {
  const { post } = setup();

  const res = await post("dance", {});

  expect(res.status).toBe(404);
});

test("the Friend's opening line and replies are spoken in the Call's voice", async () => {
  const { post, startCall } = setup(0);
  const { body } = await startCall();

  const res = await post("message", { callId: body.callId, text: "Hint?" });

  expect(body.audio).toBe(audioOf("provisional-ellie", "Friend line 1"));
  expect((await res.json()).audio).toBe(
    audioOf("provisional-ellie", "Friend line 2"),
  );
});

test("if the voice fails, the Call carries on as text only", async () => {
  const { post, startCall } = setup(0, brokenTts);
  const { res, body } = await startCall();

  const reply = await post("message", { callId: body.callId, text: "Hint?" });

  expect(res.status).toBe(200);
  expect(body.reply).toBe("Friend line 1");
  expect(body.audio).toBeUndefined();
  expect(await reply.json()).toEqual({ reply: "Friend line 2" });
});

test("Fish Audio is asked for the reply in the Call's voice, and its key stays on the server", async () => {
  const requests: Request[] = [];

  const fishAudio = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(input, init));

    return new Response(new TextEncoder().encode("mp3"));
  };

  // Bun's fetch type also carries preconnect
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(fishAudio, { preconnect: fetch.preconnect }),
  );

  const { startCall } = setup(0, fishTts("secret-key"));
  const { res, body } = await startCall();

  expect(requests[0]?.url).toBe("https://api.fish.audio/v1/tts");
  expect(requests[0]?.headers.get("Authorization")).toBe("Bearer secret-key");
  expect(await requests[0]?.json()).toMatchObject({
    text: "Friend line 1",
    reference_id: "provisional-ellie",
  });
  expect(body.audio).toBe(`data:audio/mpeg;base64,${btoa("mp3")}`);
  expect(JSON.stringify(body)).not.toContain("secret-key");
  expect(res.headers.get("Authorization")).toBeNull();
});

test("without a Fish Audio key the Call is text only", async () => {
  const { body } = await setup(0, fishTts("")).startCall();

  expect(body.reply).toBe("Friend line 1");
  expect(body.audio).toBeUndefined();
});
