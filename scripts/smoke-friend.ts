/**
 * Phone a Friend smoke test: one real Call against the real services
 * (Kev and Ollama on Rindr through the tunnel, Fish Audio TTS and ASR, Redis).
 * Not part of `bun test`, and it spends Fish Audio credits and one of the
 * five Calls per IP per hour.
 *
 *   bun run dev          # in one terminal
 *   bun run smoke:friend # in another, from the same directory
 *
 * Both scripts load env through varlock (.env.schema plus .env.local).
 * Required: KEV_URL, KEV_API_KEY, OLLAMA_URL, FISH_API_KEY, REDIS_URL,
 * CALL_TOKEN_SECRET. Optional: OLLAMA_MODEL
 * (default llama3.2), CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET (the
 * Cloudflare Access service token, needed for the tunnel hostnames), and
 * SMOKE_URL for the running server (default http://localhost:3000).
 * Each step prints PASS or FAIL; the first FAIL exits 1.
 */
import { RedisClient } from "bun";

import { accessHeaders } from "../src/api/cloudflareAccess";

type Env = Partial<Record<string, string>>;

const required = [
  "KEV_URL",
  "KEV_API_KEY",
  "OLLAMA_URL",
  "FISH_API_KEY",
  "REDIS_URL",
  "CALL_TOKEN_SECRET",
];

export const missingEnv = (env: Env) =>
  required.filter((name) => !env[name]?.trim());

const expectOk = async (res: Response, what: string) => {
  if (!res.ok)
    throw new Error(`${what} replied ${res.status}: ${await res.text()}`);
};

const main = async (env: Env) => {
  const missing = missingEnv(env);

  if (missing.length > 0) {
    console.error(
      `Missing env: ${missing.join(", ")}. Set them in .env.local (see #4).`,
    );
    process.exit(1);
  }

  // SAFETY: missingEnv just checked every required name is set
  const { KEV_URL, KEV_API_KEY, OLLAMA_URL, REDIS_URL } = env as Record<
    string,
    string
  >;

  const server = env.SMOKE_URL ?? "http://localhost:3000";
  const model = env.OLLAMA_MODEL ?? "llama3.2";
  const access = accessHeaders(env);
  const redis = new RedisClient(REDIS_URL);

  if (!access["CF-Access-Client-Id"])
    console.warn(
      "CF_ACCESS_CLIENT_ID/SECRET unset: tunnel hostnames will reject the probes.",
    );

  const post = async (operation: string, body: Record<string, string>) => {
    const res = await fetch(`${server}/api/friend/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    await expectOk(res, operation);

    return res.json();
  };

  let callId = "";
  let audio = "";

  const steps: [string, () => Promise<string>][] = [
    [
      "Kev reachable",
      async () => {
        await expectOk(
          await fetch(`${KEV_URL}/v1/models`, {
            headers: { ...access, Authorization: `Bearer ${KEV_API_KEY}` },
          }),
          "Kev",
        );

        return KEV_URL;
      },
    ],
    [
      "Kev refuses a request without its API key",
      async () => {
        const res = await fetch(`${KEV_URL}/v1/models`, { headers: access });

        if (res.status !== 401)
          throw new Error(`Kev replied ${res.status}, expected 401`);

        return "401";
      },
    ],
    [
      "Ollama serves the chat model",
      async () => {
        const res = await fetch(`${OLLAMA_URL}/api/tags`, { headers: access });

        await expectOk(res, "Ollama");

        const { models }: { models: { name: string }[] } = await res.json();

        if (
          !models.some(({ name }) => name.split(":")[0] === model.split(":")[0])
        )
          throw new Error(
            `${model} not pulled (have ${models.map(({ name }) => name).join(", ")})`,
          );

        return model;
      },
    ],
    ["Redis reachable", () => redis.ping()],
    [
      "Start a Call (reply with audio)",
      async () => {
        const start = await post("start", {
          word: "cat",
          category: "Animals",
          difficulty: "easy",
        });

        if (!start.audio)
          throw new Error(`no audio, TTS failed: "${start.reply}"`);

        ({ callId, audio } = start);

        return `${start.friend}: ${start.reply}`;
      },
    ],
    [
      "Call stored in Redis",
      async () => {
        if (!(await redis.exists(`call:${callId}`)))
          throw new Error(
            "no call:<token> key; is the server running without REDIS_URL?",
          );

        return "call:<token> present";
      },
    ],
    [
      "Send a message (reply with audio)",
      async () => {
        const {
          reply,
          audio: replyAudio,
          hangUp,
        } = await post("message", {
          callId,
          text: "Can you give me a hint?",
        });

        if (hangUp) throw new Error(`Friend hung up (${hangUp}): "${reply}"`);

        if (!replyAudio) throw new Error(`no audio, TTS failed: "${reply}"`);

        return reply;
      },
    ],
    [
      "Transcribe a sample clip",
      async () => {
        // The opening line's mp3 doubles as the sample clip
        const form = new FormData();

        form.append("callId", callId);
        form.append("audio", await (await fetch(audio)).blob(), "sample.mp3");

        const res = await fetch(`${server}/api/friend/transcribe`, {
          method: "POST",
          body: form,
        });

        await expectOk(res, "transcribe");

        const { text }: { text: string } = await res.json();

        if (!text.trim()) throw new Error("empty transcript");

        return text;
      },
    ],
    [
      "Hang up",
      async () => {
        await post("hang-up", { callId });

        if (await redis.exists(`call:${callId}`))
          throw new Error("Call still in Redis");

        return "Call deleted";
      },
    ],
  ];

  for (const [name, run] of steps) {
    try {
      console.log(`PASS ${name}: ${await run()}`);
    } catch (error) {
      console.error(
        `FAIL ${name}: ${error instanceof Error ? error.message : error}`,
      );
      redis.close();
      process.exit(1);
    }
  }

  redis.close();
  console.log("All steps passed.");
};

if (import.meta.main) await main(Bun.env);
