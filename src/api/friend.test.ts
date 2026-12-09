import { expect, test } from "bun:test";

import { type ChatMessage, friendHandler, memoryCallStore } from "./friend";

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

// Hears "Is there an E?" unless told to fail like a Fish ASR outage
const fakeAsr = (fails = false) => ({
  transcribe: async (audio: Blob) => {
    if (fails || audio.size === 0) throw new Error("ASR down");

    return "Is there an E?";
  },
});

const setup = (random = 0, asr = fakeAsr()) => {
  const chat = fakeChat();

  const handle = friendHandler({
    chat,
    asr,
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

  const transcribe = (callId: string, audio = new Blob(["speech"])) => {
    const form = new FormData();

    form.append("callId", callId);
    form.append("audio", audio);

    return handle(
      new Request("http://localhost/api/friend/transcribe", {
        method: "POST",
        body: form,
      }),
    );
  };

  return { chat, post, startCall, transcribe };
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
  expect(await res.json()).toEqual({ reply: "Friend line 2" });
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

test("an unknown operation is not found", async () => {
  const { post } = setup();

  const res = await post("dance", {});

  expect(res.status).toBe(404);
});

test("a recording is transcribed into the player's words", async () => {
  const { startCall, transcribe } = setup();
  const { body } = await startCall();

  const res = await transcribe(body.callId);

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ text: "Is there an E?" });
});

test("a transcription failure tells the client to use Web Speech", async () => {
  const { startCall, transcribe } = setup(0, fakeAsr(true));
  const { body } = await startCall();

  const res = await transcribe(body.callId);

  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ error: "asr-failed" });
});

test("a recording for an unknown Call is refused", async () => {
  const { transcribe } = setup();

  const res = await transcribe("nope");

  expect(res.status).toBe(404);
});

test("a transcription request without audio is rejected", async () => {
  const { post, startCall } = setup();
  const { body } = await startCall();

  const res = await post("transcribe", { callId: body.callId });

  expect(res.status).toBe(400);
});

test("a recording over 1 MB is rejected before it reaches Fish Audio", async () => {
  const { startCall, transcribe } = setup();
  const { body } = await startCall();

  const res = await transcribe(
    body.callId,
    new Blob([new Uint8Array(1_048_577)]),
  );

  expect(res.status).toBe(413);
});
