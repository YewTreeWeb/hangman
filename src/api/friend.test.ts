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

const setup = (random = 0) => {
  const chat = fakeChat();

  const handle = friendHandler({
    chat,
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
