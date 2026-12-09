/**
 * The Friend API behind Phone a Friend: start a Call, send the Friend a
 * message, hang up. Every outside service comes in through FriendDeps so
 * tests pass fakes and later tickets swap in Kev, Fish Audio and Redis.
 */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatClient = {
  chat: (messages: ChatMessage[]) => Promise<string>;
};

export type CallRecord = {
  friend: string;
  messages: ChatMessage[];
  lastActivity: number;
  // Player messages so far, for the Message Limit
  messageCount?: number;
};

type HangUpReason = "limit" | "idle";

const MESSAGE_LIMIT = 10;

const IDLE_MS = 45_000;

// The Friend has already gone, so no model call (and no credits) is spent
const idleLine = "Hello? Are you still there? I'll let you go. Bye!";

export type CallStore = {
  get: (callId: string) => Promise<CallRecord | undefined>;
  set: (callId: string, call: CallRecord) => Promise<void>;
  delete: (callId: string) => Promise<void>;
};

export type FriendDeps = {
  chat: ChatClient;
  store: CallStore;
  now: () => number;
  random: () => number;
};

// ponytail: provisional names until the curated Fish Audio voices land (#12)
const friendNames = ["Ellie", "Marcus", "Priya", "Oscar"];

// ponytail: in-memory, lost on restart and never expires; Redis replaces it (#11)
export const memoryCallStore = (): CallStore => {
  const calls = new Map<string, CallRecord>();

  return {
    get: async (callId) => calls.get(callId),
    set: async (callId, call) => {
      calls.set(callId, call);
    },
    delete: async (callId) => {
      calls.delete(callId);
    },
  };
};

const persona = (friend: string, word: string, category: string) =>
  [
    `You are ${friend}, a cheerful friend taking a phone call from someone playing hangman.`,
    `The word they are trying to guess is "${word}" (category: ${category}).`,
    "Keep every reply to one or two short spoken sentences. Never mention being an AI.",
  ].join(" ");

const ringing = "(The phone rings. Answer it and ask what they need.)";

// Steers the reply to a given player message; sent for that reply only
const stageNotes = new Map([
  [8, "After answering, mention in passing that you have to go soon."],
  [
    MESSAGE_LIMIT,
    "Answer briefly, then make a believable excuse and say goodbye. This is your last line.",
  ],
]);

// Missing or blank fields come back as null so the caller can answer 400
const readFields = async <Key extends string>(req: Request, keys: Key[]) => {
  const body: Partial<Record<Key, string>> | null = await req
    .json()
    .catch(() => null);

  const fields = Object.fromEntries(
    keys.map((key) => [key, String(body?.[key] ?? "").trim()]),
  );

  // SAFETY: fields holds exactly the requested keys, each mapped to a string
  return Object.values(fields).every(Boolean)
    ? (fields as Record<Key, string>)
    : null;
};

const badRequest = () =>
  Response.json({ error: "bad-request" }, { status: 400 });

const notFound = () => Response.json({ error: "not-found" }, { status: 404 });

export const friendHandler = ({ chat, store, now, random }: FriendDeps) => {
  const start = async (req: Request) => {
    const input = await readFields(req, ["word", "category"]);

    if (!input) return badRequest();

    const friend =
      friendNames[Math.floor(random() * friendNames.length)] ?? "Ellie";

    const messages: ChatMessage[] = [
      { role: "system", content: persona(friend, input.word, input.category) },
    ];

    const reply = await chat.chat([
      ...messages,
      { role: "user", content: ringing },
    ]);

    const callId = crypto.randomUUID();

    await store.set(callId, {
      friend,
      messages: [...messages, { role: "assistant", content: reply }],
      lastActivity: now(),
    });

    return Response.json({ callId, friend, reply });
  };

  const message = async (req: Request) => {
    const input = await readFields(req, ["callId", "text"]);

    if (!input) return badRequest();

    const call = await store.get(input.callId);

    if (!call) return notFound();

    if (now() - call.lastActivity >= IDLE_MS) {
      await store.delete(input.callId);

      return Response.json({ reply: idleLine, hangUp: "idle" });
    }

    const messages: ChatMessage[] = [
      ...call.messages,
      { role: "user", content: input.text },
    ];

    const messageCount = (call.messageCount ?? 0) + 1;

    const hangUp: HangUpReason | undefined =
      messageCount >= MESSAGE_LIMIT ? "limit" : undefined;

    const note = stageNotes.get(messageCount);

    const reply = await chat.chat(
      note ? [...messages, { role: "system", content: note }] : messages,
    );

    if (hangUp) {
      await store.delete(input.callId);

      return Response.json({ reply, hangUp });
    }

    await store.set(input.callId, {
      ...call,
      messages: [...messages, { role: "assistant", content: reply }],
      lastActivity: now(),
      messageCount,
    });

    return Response.json({ reply });
  };

  const hangUp = async (req: Request) => {
    const input = await readFields(req, ["callId"]);

    if (!input) return badRequest();

    await store.delete(input.callId);

    return Response.json({ ended: true });
  };

  return async (req: Request) => {
    switch (new URL(req.url).pathname.split("/").at(-1)) {
      case "start":
        return start(req);
      case "message":
        return message(req);
      case "hang-up":
        return hangUp(req);
      default:
        return notFound();
    }
  };
};

// Ollama's /api/chat, non-streaming
export const ollamaChat = (
  url = Bun.env.OLLAMA_URL ?? "http://localhost:11434",
  model = Bun.env.OLLAMA_MODEL ?? "llama3.2",
): ChatClient => ({
  chat: async (messages) => {
    const res = await fetch(`${url}/api/chat`, {
      method: "POST",
      body: JSON.stringify({ model, messages, stream: false }),
    });

    if (!res.ok) throw new Error(`Ollama replied ${res.status}`);

    const body: { message: { content: string } } = await res.json();

    return body.message.content;
  },
});
