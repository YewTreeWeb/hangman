// The Friend API routes, built from the environment and apiRoutes' Redis client
import type { RedisClient } from "bun";

import { fishTts } from "./api/fishTts";
import { friendHandler, memoryCallStorage, thresholdFrom } from "./api/friend";
import { kevClient, kevWithoutKey } from "./api/kevClient";
import { ollamaChat } from "./api/ollamaChat";
import { redisCallStorage } from "./api/redisCallStorage";
import words from "./data/words.json";

// redis: unset keeps Calls in memory for dev
// clientIpHeader: the header the proxy in front sets to the client's IP
export function friendRoutes(
  redis: RedisClient | undefined,
  clientIpHeader?: string,
) {
  // Every server instance must share the secret once Calls live in Redis.
  // Without Redis a per-process secret is fine: memory Calls die on restart too.
  const callTokenSecret =
    Bun.env.CALL_TOKEN_SECRET ?? (redis ? undefined : crypto.randomUUID());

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

  return friendHandler({
    chat: ollamaChat(ollamaUrl),
    tts: fishTts(),
    kev: kevApiKey ? kevClient(kevApiKey, kevUrl) : kevWithoutKey,
    thresholds: {
      rude: thresholdFrom(Bun.env.KEV_RUDE_THRESHOLD),
      jailbreak: thresholdFrom(Bun.env.KEV_JAILBREAK_THRESHOLD),
    },
    storage: redis ? redisCallStorage(redis) : memoryCallStorage(),
    now: Date.now,
    random: Math.random,
    words: Object.fromEntries(
      Object.entries(words).map(([category, list]) => [
        category,
        list.map((entry) => entry.word),
      ]),
    ),
    secret: callTokenSecret,
    clientIpHeader,
  });
}
