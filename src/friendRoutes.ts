import { RedisClient } from "bun";

import { fishTts } from "./api/fishTts";
import { friendHandler, memoryCallStorage, thresholdFrom } from "./api/friend";
import { kevClient, kevWithoutKey } from "./api/kevClient";
import { ollamaChat } from "./api/ollamaChat";
import { redisCallStorage } from "./api/redisCallStorage";
import words from "./data/words.json";

/**
 * Builds the Friend API routes from the environment, keeping Calls in Redis
 * when REDIS_URL is set and in memory otherwise.
 *
 * @param clientIpHeader - The header the proxy in front sets to the client's IP.
 * @returns The Friend API route table.
 * @throws {Error} When REDIS_URL is set without CALL_TOKEN_SECRET, or KEV_URL or OLLAMA_URL is unset.
 */
export function friendRoutes(clientIpHeader?: string) {
  const redisUrl = Bun.env.REDIS_URL;
  const redis = redisUrl ? new RedisClient(redisUrl) : undefined;

  const callTokenSecret =
    Bun.env.CALL_TOKEN_SECRET ?? (redis ? undefined : crypto.randomUUID());

  if (!callTokenSecret)
    throw new Error("CALL_TOKEN_SECRET must be set when REDIS_URL is");

  const kevUrl = Bun.env.KEV_URL;
  const ollamaUrl = Bun.env.OLLAMA_URL;

  if (!kevUrl || !ollamaUrl)
    throw new Error("KEV_URL and OLLAMA_URL must be set (see .env.schema)");

  const kevApiKey = Bun.env.KEV_API_KEY;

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
