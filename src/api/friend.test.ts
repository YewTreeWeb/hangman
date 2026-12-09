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
  let time = 1_000;

  const handle = friendHandler({
    chat,
    store: memoryCallStore(),
    now: () => time,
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

  // Moves the injected clock on, for idle Hang-ups
  const wait = (ms: number) => {
    time += ms;
  };

  return { chat, post, startCall, wait };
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

// Sends the player's messages one by one and returns the last reply
const sendMessages = async (
  post: ReturnType<typeof setup>["post"],
  callId: string,
  count: number,
) => {
  let res = new Response();

  for (let i = 1; i <= count; i++) {
    res = await post("message", { callId, text: `Message ${i}` });
  }

  return res;
};

test("the reply to the 10th message is a Hang-up for the Message Limit", async () => {
  const { post, startCall } = setup();
  const { body } = await startCall();

  const ninth = await sendMessages(post, body.callId, 9);
  const tenth = await post("message", { callId: body.callId, text: "Bye?" });

  expect((await ninth.json()).hangUp).toBeUndefined();
  expect(await tenth.json()).toEqual({
    reply: "Friend line 11",
    hangUp: "limit",
  });
});

test("a message after the Message Limit is refused", async () => {
  const { post, startCall } = setup();
  const { body } = await startCall();

  await sendMessages(post, body.callId, 10);
  const res = await post("message", { callId: body.callId, text: "Hello?" });

  expect(res.status).toBe(404);
});

test("the Friend is steered to warn at message 8 and make an excuse at 10", async () => {
  const { chat, post, startCall } = setup();
  const { body } = await startCall();

  await sendMessages(post, body.callId, 10);

  // seen[n] is the conversation behind the reply to message n
  const lastRoles = chat.seen.map((messages) => messages.at(-1)?.role);
  expect(lastRoles.slice(1)).toEqual([
    ...Array(7).fill("user"),
    "system",
    "user",
    "system",
  ]);
});

test("the Friend hangs up on a Call left idle for 45 seconds", async () => {
  const { chat, post, startCall, wait } = setup();
  const { body } = await startCall();

  wait(45_000);
  const res = await post("message", { callId: body.callId, text: "Sorry!" });
  const again = await post("message", { callId: body.callId, text: "Hi?" });

  expect((await res.json()).hangUp).toBe("idle");
  expect(chat.seen).toHaveLength(1);
  expect(again.status).toBe(404);
});

test("a Call idle for just under 45 seconds carries on", async () => {
  const { post, startCall, wait } = setup();
  const { body } = await startCall();

  wait(44_999);
  const res = await post("message", { callId: body.callId, text: "Here" });

  expect(await res.json()).toEqual({ reply: "Friend line 2" });
});
