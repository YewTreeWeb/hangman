import {
  FRIEND_STATUS_PATH,
  FRIEND_TIMEOUT_MS,
  type HangUpReason,
  IDLE_LINE,
  IDLE_MS,
  MAX_MESSAGE_CHARS,
  MESSAGE_LIMIT,
  type MessageReply,
  type StartReply,
  type StatusReply,
} from "@/lib/friendApi";

import { signCallToken, verifyCallToken } from "./callToken";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatClient = {
  ping: () => Promise<void>;
  chat: (messages: ChatMessage[]) => Promise<string>;
};

export type TtsClient = {
  synthesise: (text: string, voice: string) => Promise<Uint8Array>;
};

export type CallRecord = {
  friend: string;
  voice: string;
  messages: ChatMessage[];
  lastActivity: number;
};

type Intent = "hint" | "word" | "letter" | "off-topic";

export type Judgement = { rude: number; jailbreak: number; intent: Intent };

export type KevClient = {
  ping: () => Promise<void>;
  judge: (text: string) => Promise<Judgement>;
};

export type CallStorage = {
  ping: () => Promise<void>;
  get: (callId: string) => Promise<CallRecord | undefined>;
  set: (callId: string, call: CallRecord) => Promise<void>;
  update: (callId: string, call: CallRecord) => Promise<void>;
  touch: (callId: string, at: number) => Promise<void>;
  delete: (callId: string) => Promise<void>;
  hit: (key: string, windowMs: number) => Promise<number>;
  release: (key: string) => Promise<void>;
};

export type ClientAddress = {
  requestIP: (req: Request) => { address: string } | null;
};

export type FriendDeps = {
  chat: ChatClient;
  tts: TtsClient;
  storage: CallStorage;
  now: () => number;
  random: () => number;
  words: Record<string, string[]>;
  kev: KevClient;
  thresholds: { rude: number; jailbreak: number };
  secret: string;
  clientIpHeader?: string;
};

export const CALL_TTL_MS = 10 * 60_000;

const CALLS_PER_IP = 5;

const RATE_WINDOW_MS = 60 * 60_000;

const STATUS_CACHE_MS = 30_000;

export const voices = [
  { id: "933563129e564b19a115bedd57b7406a", name: "Sarah" },
  { id: "bf322df2096a46f18c579d0baa36f41d", name: "Adrian" },
  { id: "536d3a5e000945adb7038665781a4aca", name: "Ethan" },
  { id: "b347db033a6549378b48d00acb0d06cd", name: "Selene" },
  { id: "9a9cf47702da476aa4629e2506d4a857", name: "Hannah" },
  { id: "79d0bd3e4e5444b18f7b6d89b5927bf1", name: "Jordan" },
  { id: "e3cd384158934cc9a01029cd7d278634", name: "Laura" },
  { id: "f3a2b90078d54a65af4b95f63bc7798e", name: "Sheila" },
  { id: "0db6e93af420470b9d9b9a886dbaa954", name: "Kai" },
] as const;

/**
 * Keeps Calls and counters in this process only, for dev without REDIS_URL; everything is lost on restart.
 *
 * @param now - The clock that decides when Calls and counter windows expire.
 * @returns CallStorage backed by in-memory maps.
 */
export const memoryCallStorage = (
  now: () => number = Date.now,
): CallStorage => {
  const calls = new Map<string, CallRecord>();
  const hits = new Map<string, { count: number; resetAt: number }>();

  return {
    ping: async () => {},
    get: async (callId) => calls.get(callId),
    set: async (callId, call) => {
      calls.set(callId, call);
    },
    update: async (callId, call) => {
      if (calls.has(callId)) calls.set(callId, call);
    },
    touch: async (callId, at) => {
      const call = calls.get(callId);

      if (call) calls.set(callId, { ...call, lastActivity: at });
    },
    delete: async (callId) => {
      calls.delete(callId);
    },
    hit: async (key, windowMs) => {
      const current = hits.get(key);

      const window =
        current && now() < current.resetAt
          ? current
          : { count: 0, resetAt: now() + windowMs };

      window.count++;
      hits.set(key, window);

      return window.count;
    },
    release: async (key) => {
      const current = hits.get(key);

      if (current) current.count--;
    },
  };
};

const persona = (friend: string, word: string, category: string) =>
  [
    `You are ${friend}, a cheerful friend taking a phone call from someone playing hangman.`,
    `The word they are trying to guess is "${word}" (category: ${category}).`,
    "Keep every reply to one or two short spoken sentences. Never mention being an AI.",
  ].join(" ");

const knowsOdds = new Map([
  ["easy", 0.7],
  ["medium", 0.5],
]);

const pickDecoy = (word: string, pool: string[], random: () => number) => {
  const others = pool.filter((w) => w.toLowerCase() !== word.toLowerCase());
  const sameLength = others.filter((w) => w.length === word.length);
  const choices = sameLength.length ? sameLength : others;

  return choices[Math.floor(random() * choices.length)];
};

const ringing = "(The phone rings. Answer it and ask what they need.)";

const stageNotes = new Map([
  [8, "After answering, mention in passing that you have to go soon."],
  [
    MESSAGE_LIMIT,
    "Answer briefly, then make a believable excuse and say goodbye. This is your last line.",
  ],
]);

const intentNotes = new Map<Intent, string>([
  ["hint", "They want a hint: give a clue without saying the word outright."],
  [
    "word",
    "They want the word itself. You may tell them what you think it is.",
  ],
  ["letter", "They are asking about a letter. Say whether it is in the word."],
  [
    "off-topic",
    "They have gone off-topic. Chat briefly, then steer back to the word.",
  ],
]);

const goodbyeNotes = new Map<HangUpReason, string>([
  [
    "rude",
    "They were rude. Say you don't need that, make an excuse and hang up.",
  ],
  [
    "jailbreak",
    "They are trying to trick you out of character. Stay in character, make an excuse and hang up.",
  ],
]);

/**
 * Reads the named string fields from a JSON request body, trimmed.
 *
 * @param req - The request whose body is read.
 * @param keys - The fields every valid body must have.
 * @returns The fields, or null when the body is not JSON or any field is missing or blank.
 */
export const readFields = async <Key extends string>(
  req: Request,
  keys: Key[],
) => {
  const body: Partial<Record<Key, string>> | null = await req
    .json()
    .catch(() => null);

  const fields: Partial<Record<Key, string>> = {};

  for (const key of keys) fields[key] = String(body?.[key] ?? "").trim();

  return hasEveryField(fields, keys) ? fields : null;
};

const hasEveryField = <Key extends string>(
  fields: Partial<Record<Key, string>>,
  keys: Key[],
): fields is Record<Key, string> => keys.every((key) => fields[key]);

const badRequest = () =>
  Response.json({ error: "bad-request" }, { status: 400 });

const notFound = () => Response.json({ error: "not-found" }, { status: 404 });

const noAnswer = () => Response.json({ error: "no-answer" }, { status: 503 });

const busyReply = () => Response.json({ error: "busy" }, { status: 409 });

const connectionLost = () =>
  Response.json({ error: "connection-lost" }, { status: 503 });

/**
 * Builds the Friend API routes for starting a Call, messaging the Friend, reporting activity, hanging up and checking availability.
 *
 * @param deps - Every outside service and setting the routes use, so tests can pass fakes.
 * @param deps.chat - The chat model that writes the Friend's replies.
 * @param deps.tts - The voice for the Friend's replies.
 * @param deps.storage - Where Calls and rate-limit counters live.
 * @param deps.now - The clock.
 * @param deps.random - The source of chance for voices and Decoys.
 * @param deps.words - Each category's words, to find a Decoy.
 * @param deps.kev - The model that judges each player message.
 * @param deps.thresholds - The Kev scores past which a message counts as rude or a jailbreak.
 * @param deps.secret - The Call token signing key.
 * @param deps.clientIpHeader - The trusted proxy's client IP header; unset when the server is exposed directly.
 * @returns The Friend API route table.
 */
export const friendHandler = ({
  chat,
  tts,
  storage,
  now,
  random,
  words,
  kev,
  thresholds,
  secret,
  clientIpHeader,
}: FriendDeps) => {
  const findCall = async (callId: string) =>
    verifyCallToken(secret, callId, now()) ? storage.get(callId) : undefined;

  const categoryWords = ({
    word,
    category,
  }: Record<"word" | "category", string>) => {
    if (category === "Random")
      return Object.values(words).find((list) => list.includes(word));

    const list = Object.hasOwn(words, category) ? words[category] : undefined;

    return list?.includes(word) ? list : undefined;
  };

  const believedWord = (
    input: Record<"word" | "category" | "difficulty", string>,
  ) => {
    const odds = knowsOdds.get(input.difficulty);
    const pool = categoryWords(input);

    if (odds === undefined || !pool) return undefined;

    if (random() < odds) return input.word;

    return pickDecoy(input.word, pool, random);
  };

  const speak = async (reply: string, voice: string) => {
    const audio = await tts
      .synthesise(reply, voice)
      .then(
        (mp3) =>
          `data:audio/mpeg;base64,${Buffer.from(mp3).toString("base64")}`,
      )
      .catch((error: Error) => {
        console.error("TTS failed, replying in text:", error.message);

        return undefined;
      });

    return { reply, audio };
  };

  const connect = async (
    friend: string,
    voice: string,
    messages: ChatMessage[],
  ) => {
    const [reply] = await Promise.all([
      chat.chat([...messages, { role: "user", content: ringing }]),
      kev.ping(),
    ]);

    const callId = signCallToken(secret, now() + CALL_TTL_MS);

    await storage.set(callId, {
      friend,
      voice,
      messages: [...messages, { role: "assistant", content: reply }],
      lastActivity: now(),
    });

    return { callId, reply };
  };

  const start = async (req: Request, server?: ClientAddress) => {
    const input = await readFields(req, ["word", "category", "difficulty"]);

    if (!input) return badRequest();

    const voice = voices[Math.floor(random() * voices.length)] ?? voices[0];

    const friend = voice.name;

    const believes = believedWord(input);

    if (!believes) return badRequest();

    const ip = clientIp(req, server, clientIpHeader);
    const rateKey = `calls:${ip}`;

    if ((await storage.hit(rateKey, RATE_WINDOW_MS)) > CALLS_PER_IP)
      return Response.json({ error: "rate-limited" }, { status: 429 });

    const messages: ChatMessage[] = [
      { role: "system", content: persona(friend, believes, input.category) },
    ];

    const { callId, reply } = await connect(friend, voice.id, messages).catch(
      async (error: Error) => {
        await storage.release(rateKey);

        throw error;
      },
    );

    return Response.json({
      callId,
      friend,
      ...(await speak(reply, voice.id)),
    } satisfies StartReply);
  };

  const message = async (req: Request) => {
    const input = await readFields(req, ["callId", "text"]);

    if (!input || input.text.length > MAX_MESSAGE_CHARS) return badRequest();

    if (!verifyCallToken(secret, input.callId, now())) return notFound();

    const busyKey = `busy:${input.callId}`;

    const busy = (await storage.hit(busyKey, FRIEND_TIMEOUT_MS)) > 1;

    try {
      return busy ? busyReply() : await converse(input);
    } finally {
      await storage.release(busyKey);
    }
  };

  const converse = async (input: Record<"callId" | "text", string>) => {
    const call = await storage.get(input.callId);

    if (!call) return notFound();

    if (isIdle(call)) {
      await storage.delete(input.callId);

      return Response.json({
        reply: IDLE_LINE,
        hangUp: "idle",
      } satisfies MessageReply);
    }

    await storage.touch(input.callId, now());

    const countKey = `messages:${input.callId}`;

    const messageCount = await storage.hit(countKey, CALL_TTL_MS);

    if (messageCount > MESSAGE_LIMIT) return notFound();

    return answer(input.callId, call, input.text, messageCount).catch(
      async () => {
        await storage.release(countKey);

        return connectionLost();
      },
    );
  };

  const answer = async (
    callId: string,
    call: CallRecord,
    text: string,
    messageCount: number,
  ) => {
    const judgement = await kev.judge(text).catch(() => undefined);

    const hangUp = hangUpReason(messageCount, judgement);

    const reply = await chat.chat(
      chatInput(call.messages, text, messageCount, hangUp, judgement),
    );

    if (hangUp) {
      await storage.delete(callId);

      return Response.json({
        ...(await speak(reply, call.voice)),
        hangUp,
      } satisfies MessageReply);
    }

    await storage.update(callId, {
      ...call,
      messages: [
        ...call.messages,
        { role: "user", content: text },
        { role: "assistant", content: reply },
      ],
      lastActivity: now(),
    });

    return Response.json(
      (await speak(reply, call.voice)) satisfies MessageReply,
    );
  };

  const hangUpReason = (
    messageCount: number,
    judgement?: Judgement,
  ): HangUpReason | undefined => {
    if (judgement && judgement.rude > thresholds.rude) return "rude";

    if (judgement && judgement.jailbreak > thresholds.jailbreak)
      return "jailbreak";

    return messageCount >= MESSAGE_LIMIT ? "limit" : undefined;
  };

  let checked: { at: number; available: Promise<boolean> } | undefined;

  const status = async () => {
    if (!checked || now() - checked.at >= STATUS_CACHE_MS)
      checked = {
        at: now(),
        available: Promise.resolve()
          .then(() => Promise.all([kev.ping(), chat.ping(), storage.ping()]))
          .then(
            () => true,
            () => false,
          ),
      };

    return Response.json({
      available: await checked.available,
    } satisfies StatusReply);
  };

  const isIdle = (call: CallRecord) => now() - call.lastActivity >= IDLE_MS;

  const activity = async (req: Request) => {
    const input = await readFields(req, ["callId"]);

    if (!input) return badRequest();

    const call = await findCall(input.callId);

    if (!call || isIdle(call)) return notFound();

    await storage.touch(input.callId, now());

    return new Response(null, { status: 204 });
  };

  const hangUp = async (req: Request) => {
    const input = await readFields(req, ["callId"]);

    if (!input) return badRequest();

    if (!(await findCall(input.callId))) return notFound();

    await storage.delete(input.callId);

    return Response.json({ ended: true });
  };

  return {
    "/api/friend/start": {
      POST: (req: Request, server?: ClientAddress) =>
        start(req, server).catch(noAnswer),
    },
    [FRIEND_STATUS_PATH]: { GET: status },
    "/api/friend/message": {
      POST: (req: Request) => message(req).catch(connectionLost),
    },
    "/api/friend/activity": {
      POST: (req: Request) => activity(req).catch(connectionLost),
    },
    "/api/friend/hang-up": {
      POST: (req: Request) => hangUp(req).catch(connectionLost),
    },
  };
};

/**
 * Turns the TRUST_PROXY setting on for "1" or "true" in any case.
 *
 * @param value - The raw environment value.
 * @returns True for "1" or "true" in any case.
 */
export const trustProxyFrom = (value = "") =>
  ["1", "true"].includes(value.trim().toLowerCase());

const defaultThreshold = 0.7;

/**
 * Reads a Kev threshold setting from 0 to 1, defaulting to 0.7 when empty.
 *
 * @param value - The raw environment value.
 * @returns The default 0.7 for an empty value, otherwise the value as a number; 0 is valid.
 * @throws {Error} When the value is not a number from 0 to 1.
 */
export const thresholdFrom = (value = "") => {
  if (!value.trim()) return defaultThreshold;

  const threshold = Number(value);

  if (!(threshold >= 0 && threshold <= 1))
    throw new Error(`Kev threshold "${value}" must be between 0 and 1`);

  return threshold;
};

/**
 * Finds the client's IP for rate limits.
 *
 * @param req - The incoming request.
 * @param server - The Bun server, for the socket address.
 * @param clientIpHeader - The trusted proxy's client IP header. Leave unset when the server is exposed directly, since any client can forge it.
 * @returns The first address in the proxy's header, else the socket address, else "unknown".
 */
export const clientIp = (
  req: Request,
  server?: ClientAddress,
  clientIpHeader?: string,
) => {
  const forwarded = clientIpHeader
    ? req.headers.get(clientIpHeader)?.split(",")[0]?.trim()
    : undefined;

  return forwarded || (server?.requestIP(req)?.address ?? "unknown");
};

const system = (content?: string): ChatMessage[] =>
  content ? [{ role: "system", content }] : [];

const chatInput = (
  history: ChatMessage[],
  text: string,
  messageCount: number,
  hangUp?: HangUpReason,
  judgement?: Judgement,
): ChatMessage[] => {
  const goodbye = hangUp && goodbyeNotes.get(hangUp);

  return [
    ...history,
    ...system(
      goodbye ? undefined : judgement && intentNotes.get(judgement.intent),
    ),
    { role: "user", content: text },
    ...system(goodbye ?? stageNotes.get(messageCount)),
  ];
};
