// First import: patches console and Response for redaction and leak detection.
// Under `varlock run` it reuses the injected env rather than resolving again.
import "varlock/auto-load";

import { RedisClient, serve } from "bun";

import { fishTts } from "./api/fishTts";
import {
  friendHandler,
  memoryCallStore,
  thresholdFrom,
  trustProxyFrom,
} from "./api/friend";
import { kevClient, kevWithoutKey } from "./api/kevClient";
import { ollamaChat } from "./api/ollamaChat";
import { redisCallStore } from "./api/redisCallStore";
import words from "./data/words.json";
import index from "./index.html";

// Upstash in production (a rediss:// URL); unset keeps Calls in memory for dev
const redisUrl = Bun.env.REDIS_URL;

// Every server instance must share the secret once Calls live in Redis.
// Without Redis a per-process secret is fine: memory Calls die on restart too.
const callTokenSecret =
  Bun.env.CALL_TOKEN_SECRET ?? (redisUrl ? undefined : crypto.randomUUID());

if (!callTokenSecret)
  throw new Error("CALL_TOKEN_SECRET must be set when REDIS_URL is");

// .env.schema owns the model URLs (the tunnel hostnames); there's no fallback
const kevUrl = Bun.env.KEV_URL;
const ollamaUrl = Bun.env.OLLAMA_URL;

if (!kevUrl || !ollamaUrl)
  throw new Error("KEV_URL and OLLAMA_URL must be set (see .env.schema)");

const kevApiKey = Bun.env.KEV_API_KEY;

// The rest of the game works without Kev, so this warns rather than stops
if (!kevApiKey)
  console.warn(
    "KEV_API_KEY is not set: Phone a Friend is unavailable until it is.",
  );

const friendRoutes = friendHandler({
  chat: ollamaChat(ollamaUrl),
  tts: fishTts(),
  kev: kevApiKey ? kevClient(kevApiKey, kevUrl) : kevWithoutKey,
  thresholds: {
    rude: thresholdFrom(Bun.env.KEV_RUDE_THRESHOLD),
    jailbreak: thresholdFrom(Bun.env.KEV_JAILBREAK_THRESHOLD),
  },
  store: redisUrl
    ? redisCallStore(new RedisClient(redisUrl))
    : memoryCallStore(),
  now: Date.now,
  random: Math.random,
  words: Object.fromEntries(
    Object.entries(words).map(([category, list]) => [
      category,
      list.map((entry) => entry.word),
    ]),
  ),
  secret: callTokenSecret,
  trustProxy: trustProxyFrom(Bun.env.TRUST_PROXY),
});

const server = serve({
  routes: {
    // Serve index.html for all unmatched routes.
    "/*": index,

    ...friendRoutes,

    "/api/hello": {
      GET() {
        return Response.json({
          message: "Hello, world!",
          method: "GET",
        });
      },
      PUT() {
        return Response.json({
          message: "Hello, world!",
          method: "PUT",
        });
      },
    },

    "/api/hello/:name": (req) => {
      const name = req.params.name;

      return Response.json({
        message: `Hello, ${name}!`,
      });
    },
  },

  development: process.env.NODE_ENV !== "production" && {
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
