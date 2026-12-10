import { expect, test } from "bun:test";

import { main, missingEnv } from "./smoke-friend-main";

test("missingEnv lists every required variable that is unset or blank", () => {
  expect(
    missingEnv({ KEV_URL: "https://kev.example", OLLAMA_URL: " " }),
  ).toEqual([
    "KEV_API_KEY",
    "OLLAMA_URL",
    "FISH_API_KEY",
    "REDIS_URL",
    "CALL_TOKEN_SECRET",
  ]);
});

test("missingEnv is empty when everything is set", () => {
  expect(
    missingEnv({
      KEV_URL: "a",
      KEV_API_KEY: "k",
      OLLAMA_URL: "b",
      FISH_API_KEY: "c",
      REDIS_URL: "d",
      CALL_TOKEN_SECRET: "e",
    }),
  ).toEqual([]);
});

const outputSink = () => {
  const lines: string[] = [];

  const write = (...parts: unknown[]) => {
    lines.push(parts.join(" "));
  };

  return { lines, output: { log: write, warn: write, error: write } };
};

const env = {
  KEV_URL: "https://kev.example",
  KEV_API_KEY: "kev-key",
  OLLAMA_URL: "https://ollama.example",
  FISH_API_KEY: "fish-key",
  REDIS_URL: "redis://redis.example",
  CALL_TOKEN_SECRET: "call-secret",
  CF_ACCESS_CLIENT_ID: "access-id",
  CF_ACCESS_CLIENT_SECRET: "access-secret",
  SMOKE_URL: "http://app.example",
};

// A healthy Kev, Ollama, app server and Redis; failure tests break one part.
const fakeWorld = () => {
  const keys = new Set<string>();

  const redis = {
    closed: false,
    ping: async () => "PONG" as const,
    exists: async (key: string) => keys.has(key),
    close() {
      redis.closed = true;
    },
  };

  const routes = new Map<string, (init?: RequestInit) => Response>([
    [
      "https://kev.example/v1/models",
      (init) =>
        new Headers(init?.headers).has("Authorization")
          ? Response.json({ data: [] })
          : new Response("no key", { status: 401 }),
    ],
    [
      "https://ollama.example/api/tags",
      () => Response.json({ models: [{ name: "llama3.2:latest" }] }),
    ],
    [
      "http://app.example/api/friend/start",
      () => {
        keys.add("call:c1");

        return Response.json({
          callId: "c1",
          audio: "http://app.example/opening.mp3",
          friend: "Gran",
          reply: "Hello, dear",
        });
      },
    ],
    [
      "http://app.example/api/friend/message",
      () =>
        Response.json({ reply: "It purrs", audio: "data:audio/mpeg;base64," }),
    ],
    ["http://app.example/opening.mp3", () => new Response("mp3")],
    [
      "http://app.example/api/friend/transcribe",
      () => Response.json({ text: "Is it a cat?" }),
    ],
    [
      "http://app.example/api/friend/hang-up",
      () => {
        keys.delete("call:c1");

        return Response.json({});
      },
    ],
  ]);

  const fetch = async (url: string, init?: RequestInit) => {
    const route = routes.get(url);

    if (!route) throw new Error(`unexpected fetch ${url}`);

    return route(init);
  };

  return { redis, routes, fetch };
};

const passLines = [
  "PASS Kev reachable: https://kev.example",
  "PASS Kev refuses a request without its API key: 401",
  "PASS Ollama serves the chat model: llama3.2",
  "PASS Redis reachable: PONG",
  "PASS Start a Call (reply with audio): Gran: Hello, dear",
  "PASS Call stored in Redis: call:<token> present",
  "PASS Send a message (reply with audio): It purrs",
  "PASS Transcribe a sample clip: Is it a cat?",
  "PASS Hang up: Call deleted",
];

test("main runs every step in order and exits 0 when all pass", async () => {
  const { lines, output } = outputSink();
  const { redis, fetch } = fakeWorld();

  const code = await main(env, { fetch, connectRedis: () => redis, output });

  expect(lines).toEqual([...passLines, "All steps passed."]);
  expect(code).toBe(0);
  expect(redis.closed).toBe(true);
});

test("main exits 1 naming the missing env without touching anything", async () => {
  const { lines, output } = outputSink();
  const touched: string[] = [];

  const code = await main(
    { KEV_URL: "https://kev.example" },
    {
      fetch: async (url) => {
        touched.push(url);

        return new Response();
      },
      connectRedis: (url) => {
        touched.push(url);
        throw new Error("Redis should not be opened");
      },
      output,
    },
  );

  expect(code).toBe(1);
  expect(touched).toEqual([]);
  expect(lines).toEqual([
    "Missing env: KEV_API_KEY, OLLAMA_URL, FISH_API_KEY, REDIS_URL, CALL_TOKEN_SECRET. Set them in .env.local (see #4).",
  ]);
});

type World = ReturnType<typeof fakeWorld>;

// [failing step, how many steps pass before it, how to break it, reason]
const failures: [string, number, (world: World) => void, string][] = [
  [
    "Kev reachable",
    0,
    ({ routes }) => {
      routes.set(
        "https://kev.example/v1/models",
        () => new Response("down", { status: 502 }),
      );
    },
    "Kev replied 502: down",
  ],
  [
    "Kev refuses a request without its API key",
    1,
    ({ routes }) => {
      routes.set("https://kev.example/v1/models", () => Response.json({}));
    },
    "Kev replied 200, expected 401",
  ],
  [
    "Ollama serves the chat model",
    2,
    ({ routes }) => {
      routes.set("https://ollama.example/api/tags", () =>
        Response.json({ models: [{ name: "mistral:7b" }] }),
      );
    },
    "llama3.2 not pulled (have mistral:7b)",
  ],
  [
    "Redis reachable",
    3,
    ({ redis }) => {
      redis.ping = () => Promise.reject(new Error("ECONNREFUSED"));
    },
    "ECONNREFUSED",
  ],
  [
    "Start a Call (reply with audio)",
    4,
    ({ routes }) => {
      routes.set(
        "http://app.example/api/friend/start",
        () => new Response("slow down", { status: 429 }),
      );
    },
    "start replied 429: slow down",
  ],
  [
    "Start a Call (reply with audio)",
    4,
    ({ routes }) => {
      routes.set("http://app.example/api/friend/start", () =>
        Response.json({ callId: "c1", audio: "", reply: "Hello, dear" }),
      );
    },
    'no audio, TTS failed: "Hello, dear"',
  ],
  [
    "Call stored in Redis",
    5,
    ({ redis }) => {
      redis.exists = async () => false;
    },
    "no call:<token> key; is the server running without REDIS_URL?",
  ],
  [
    "Send a message (reply with audio)",
    6,
    ({ routes }) => {
      routes.set("http://app.example/api/friend/message", () =>
        Response.json({ reply: "Charming.", hangUp: "rude" }),
      );
    },
    'Friend hung up (rude): "Charming."',
  ],
  [
    "Send a message (reply with audio)",
    6,
    ({ routes }) => {
      routes.set("http://app.example/api/friend/message", () =>
        Response.json({ reply: "It purrs" }),
      );
    },
    'no audio, TTS failed: "It purrs"',
  ],
  [
    "Hang up",
    passLines.length - 1,
    ({ routes }) => {
      routes.set("http://app.example/api/friend/hang-up", () =>
        Response.json({}),
      );
    },
    "Call still in Redis",
  ],
];

test.each(failures)(
  "main stops at the first failure: %s after %i passes",
  async (step, passed, breakIt, reason) => {
    const { lines, output } = outputSink();
    const world = fakeWorld();

    breakIt(world);

    const code = await main(env, {
      fetch: world.fetch,
      connectRedis: () => world.redis,
      output,
    });

    expect(lines).toEqual([
      ...passLines.slice(0, passed),
      `FAIL ${step}: ${reason}`,
    ]);
    expect(code).toBe(1);
    expect(world.redis.closed).toBe(true);
  },
);

test("main warns when the Cloudflare Access token is unset", async () => {
  const { lines, output } = outputSink();
  const { redis, fetch } = fakeWorld();
  const { CF_ACCESS_CLIENT_ID: _id, ...withoutAccess } = env;

  await main(withoutAccess, { fetch, connectRedis: () => redis, output });

  expect(lines[0]).toBe(
    "CF_ACCESS_CLIENT_ID/SECRET unset: tunnel hostnames will reject the probes.",
  );
});
