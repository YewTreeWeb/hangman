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

/**
 * The Friend API behind Phone a Friend: start a Call, send the Friend a
 * message, hang up. Every outside service comes in through FriendDeps, so
 * tests pass fakes.
 */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatClient = {
  // Throws when the chat model can't be reached or isn't there to answer
  ping: () => Promise<void>;
  chat: (messages: ChatMessage[]) => Promise<string>;
};

// Turns a reply into mp3 audio in the given Fish Audio voice
export type TtsClient = {
  synthesise: (text: string, voice: string) => Promise<Uint8Array>;
};

export type CallRecord = {
  friend: string;
  voice: string;
  messages: ChatMessage[];
  lastActivity: number;
};

// What the player wants from a message, as Kev reads it
type Intent = "hint" | "word" | "letter" | "off-topic";

// Kev's answers about one player message: probabilities, plus the likeliest intent
export type Judgement = { rude: number; jailbreak: number; intent: Intent };

export type KevClient = {
  // Throws when Kev can't be reached, so a Call that can't be judged gets No Answer
  ping: () => Promise<void>;
  judge: (text: string) => Promise<Judgement>;
};

export type CallStorage = {
  // Throws when the storage can't be reached
  ping: () => Promise<void>;
  get: (callId: string) => Promise<CallRecord | undefined>;
  set: (callId: string, call: CallRecord) => Promise<void>;
  // Writes only while the Call still exists, so a reply that lands after a
  // Hang-up can't bring the Call back
  update: (callId: string, call: CallRecord) => Promise<void>;
  // Moves lastActivity on without rewriting the rest of the Call, so it can't
  // overwrite an exchange saved at the same time
  touch: (callId: string, at: number) => Promise<void>;
  delete: (callId: string) => Promise<void>;
  // Counts one more hit on key and returns the count in this window
  hit: (key: string, windowMs: number) => Promise<number>;
  // Takes back one hit, for a request that turned out not to count
  release: (key: string) => Promise<void>;
};

// The part of Bun's Server the handler needs, to rate-limit by IP
export type ClientAddress = {
  requestIP: (req: Request) => { address: string } | null;
};

export type FriendDeps = {
  chat: ChatClient;
  tts: TtsClient;
  storage: CallStorage;
  now: () => number;
  random: () => number;
  // Category name to its words; Decoys are picked from here
  words: Record<string, string[]>;
  kev: KevClient;
  // Kev probability above which the Friend hangs up
  thresholds: { rude: number; jailbreak: number };
  // Signs Call tokens; keep it out of the repo
  secret: string;
  // Header the proxy in front sets to the client's IP, such as Cloudflare's
  // cf-connecting-ip or Vercel's x-vercel-forwarded-for. Leave unset when
  // exposed directly: anyone can send any header.
  clientIpHeader?: string;
};

// How long a Call token, and its stored Call, lasts
export const CALL_TTL_MS = 10 * 60_000;

// Calls each IP may start per hour; keeps within Fish Audio's fair-use limits
const CALLS_PER_IP = 5;

const RATE_WINDOW_MS = 60 * 60_000;

// How long a status check is reused, so page loads don't each ping Rindr
const STATUS_CACHE_MS = 30_000;

// The Friend's voices: Fish Audio official English voices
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

// ponytail: in-memory and lost on restart, for local dev and tests; Calls
// rely on token expiry. Set REDIS_URL to use redisCallStorage instead.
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

// Chance the Friend knows the word; other difficulties have no Phone a Friend
const knowsOdds = new Map([
  ["easy", 0.7],
  ["medium", 0.5],
]);

// Another word from the category, the same length when the category has one
const pickDecoy = (word: string, pool: string[], random: () => number) => {
  const others = pool.filter((w) => w.toLowerCase() !== word.toLowerCase());
  const sameLength = others.filter((w) => w.length === word.length);
  const choices = sameLength.length ? sameLength : others;

  return choices[Math.floor(random() * choices.length)];
};

const ringing = "(The phone rings. Answer it and ask what they need.)";

// Steers the reply to a given player message; sent for that reply only
const stageNotes = new Map([
  [8, "After answering, mention in passing that you have to go soon."],
  [
    MESSAGE_LIMIT,
    "Answer briefly, then make a believable excuse and say goodbye. This is your last line.",
  ],
]);

// Sent ahead of the player's message, for that reply only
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

// The Friend's last line when the player is rude or tries to break character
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

// Missing or blank fields come back as null so the caller can answer 400
export const readFields = async <Key extends string>(
  req: Request,
  keys: Key[],
) => {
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

// The models (or anything else) failed before the Friend picked up
const noAnswer = () => Response.json({ error: "no-answer" }, { status: 503 });

// Another message on this Call is still being answered
const busyReply = () => Response.json({ error: "busy" }, { status: 409 });

// The models (or anything else) failed or timed out mid-Call
const connectionLost = () =>
  Response.json({ error: "connection-lost" }, { status: 503 });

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
  // A forged or expired token finds nothing, without asking the storage
  const findCall = async (callId: string) =>
    verifyCallToken(secret, callId, now()) ? storage.get(callId) : undefined;

  // The category's words, only if the word is one of them, so nothing but a
  // game's own word reaches the Friend's prompt. A Random game sends
  // "Random", so its list is whichever one holds the word.
  const categoryWords = ({
    word,
    category,
  }: Record<"word" | "category", string>) => {
    const list =
      category === "Random"
        ? Object.values(words).find((list) => list.includes(word))
        : Object.hasOwn(words, category)
          ? words[category]
          : undefined;

    return list?.includes(word) ? list : undefined;
  };

  // What the Friend believes the word is: the real one, or a Decoy. Undefined
  // when there is no Phone a Friend at this difficulty, the word isn't the
  // category's, or there is no Decoy.
  const believedWord = (
    input: Record<"word" | "category" | "difficulty", string>,
  ) => {
    const odds = knowsOdds.get(input.difficulty);
    const pool = categoryWords(input);

    if (odds === undefined || !pool) return undefined;

    if (random() < odds) return input.word;

    return pickDecoy(input.word, pool, random);
  };

  // The reply with its audio, or text only when TTS fails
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

  // The Friend picks up: the opening line, Kev reachable, and the Call saved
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

    // Checked before any model is asked; given back below if there's No Answer
    if ((await storage.hit(rateKey, RATE_WINDOW_MS)) > CALLS_PER_IP)
      return Response.json({ error: "rate-limited" }, { status: 429 });

    const messages: ChatMessage[] = [
      { role: "system", content: persona(friend, believes, input.category) },
    ];

    // Any failure up to the saved Call is No Answer and gives the slot back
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

    // Checked first so a forged token can't write a busy: key
    if (!verifyCallToken(secret, input.callId, now())) return notFound();

    const busyKey = `busy:${input.callId}`;

    // One message per Call at a time: two answers read side by side would
    // each save over the other's exchange. The window outlasts the slowest
    // answer (FRIEND_TIMEOUT_MS), so a crashed request can't hold it for long.
    const busy = (await storage.hit(busyKey, FRIEND_TIMEOUT_MS)) > 1;

    try {
      return busy ? busyReply() : await converse(input);
    } finally {
      await storage.release(busyKey);
    }
  };

  // The player's message, on a Call no other message is being answered on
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

    // The player is here even if the answer fails, so sending it again
    // straight after a lost connection isn't idle
    await storage.touch(input.callId, now());

    const countKey = `messages:${input.callId}`;

    // Counted atomically in the storage before any model is asked, so messages
    // sent at once can't all read the same count and slip past the limit
    const messageCount = await storage.hit(countKey, CALL_TTL_MS);

    if (messageCount > MESSAGE_LIMIT) return notFound();

    // A model that fails or times out loses the connection. The Call stays
    // open, and the message is given back so the player can send it again.
    return answer(input.callId, call, input.text, messageCount).catch(
      async () => {
        await storage.release(countKey);

        return connectionLost();
      },
    );
  };

  // The Friend's reply to the player's message, and the Call saved or ended
  const answer = async (
    callId: string,
    call: CallRecord,
    text: string,
    messageCount: number,
  ) => {
    // ponytail: Kev down mid-Call fails open (no Hang-up, no steering), so an
    // outage doesn't end a Call the player has already spent a Power on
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

  // Whether a Call could work: Kev, the chat model and the storage all answer.
  // The voice isn't checked, since a Call carries on as text only without it.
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

  // The mic started or stopped listening: the player is still on the Call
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
    // Anything else failing mid-Call (the storage, say) is a lost connection,
    // not a bare 500 the Call dialog can't read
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

// Only an explicit "1" or "true" trusts the proxy; anything else, unset included, doesn't
export const trustProxyFrom = (value = "") =>
  ["1", "true"].includes(value.trim().toLowerCase());

// Kev scores above this count as rude or a jailbreak, unless the env overrides it
const defaultThreshold = 0.7;

// Empty uses the default; 0 is a real setting, and anything that isn't a
// probability stops the server rather than being guessed at
export const thresholdFrom = (value = "") => {
  if (!value.trim()) return defaultThreshold;

  const threshold = Number(value);

  if (!(threshold >= 0 && threshold <= 1))
    throw new Error(`Kev threshold "${value}" must be between 0 and 1`);

  return threshold;
};

// Missing server/IP shares one "unknown" bucket. Only the proxy's own header
// counts: a plain X-Forwarded-For's left-most entry is whatever the client sent.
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

// History, then the intent note, the player's message and any stage note.
// The notes steer this reply only and are never stored.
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
