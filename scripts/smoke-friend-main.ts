// The smoke test's steps, kept apart from the smoke-friend.ts entry so tests
// can drive them with fakes without running that entry's varlock auto-load,
// which would need the real secrets.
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
] as const;

export const missingEnv = (env: Env) =>
  required.filter((name) => !env[name]?.trim());

const hasRequired = (
  env: Env,
): env is Env & Record<(typeof required)[number], string> =>
  missingEnv(env).length === 0;

type SmokeRedis = Pick<RedisClient, "ping" | "exists" | "close">;

type Deps = {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  connectRedis?: (url: string) => SmokeRedis;
  output?: Pick<Console, "log" | "warn" | "error">;
};

const expectOk = async (res: Response, what: string) => {
  if (!res.ok)
    throw new Error(`${what} replied ${res.status}: ${await res.text()}`);
};

/** Runs every step in order, printing PASS or FAIL; resolves to the exit code. */
export const main = async (
  env: Env,
  {
    fetch = globalThis.fetch,
    connectRedis = (url) => new RedisClient(url),
    output = console,
  }: Deps = {},
) => {
  if (!hasRequired(env)) {
    output.error(
      `Missing env: ${missingEnv(env).join(", ")}. Set them in .env.local (see #4).`,
    );

    return 1;
  }

  const { KEV_URL, KEV_API_KEY, OLLAMA_URL, REDIS_URL } = env;

  const server = env.SMOKE_URL ?? "http://localhost:3000";
  const model = env.OLLAMA_MODEL ?? "llama3.2";
  const access = accessHeaders(env);
  const redis = connectRedis(REDIS_URL);

  if (!access["CF-Access-Client-Id"])
    output.warn(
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
      output.log(`PASS ${name}: ${await run()}`);
    } catch (error) {
      output.error(
        `FAIL ${name}: ${error instanceof Error ? error.message : error}`,
      );
      redis.close();

      return 1;
    }
  }

  redis.close();
  output.log("All steps passed.");

  return 0;
};
