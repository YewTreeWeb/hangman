import type { ScoreStore } from "./scores";

// The RedisClient methods used here, without its overloads, so tests can fake it.
// Bun's client speaks RESP3, where ZRANGE WITHSCORES answers [member, score] pairs.
type Redis = {
  send: (command: "ZRANGE", args: string[]) => Promise<[string, number][]>;
  mget: (...keys: string[]) => Promise<(string | null)[]>;
  hget: (key: string, field: string) => Promise<string | null>;
};

// Where an account's Player Name lives (ADR 0003)
const playerKey = (sub: string) => `player:${sub}`;

// The Leaderboard in Redis (Upstash in production), laid out as ADR 0003
// says: Best Scores in the highscores sorted set keyed by account (sub),
// each account's Player Name under player:<sub>, and the names hash from
// each lowercase Player Name to its sub.
export const redisScoreStore = (redis: Redis): ScoreStore => ({
  top: async (n) => {
    const ranked = await redis.send("ZRANGE", [
      "highscores",
      "0",
      String(n - 1),
      "REV",
      "WITHSCORES",
    ]);

    // MGET with no keys is an error in Redis
    if (ranked.length === 0) return [];

    const names = await redis.mget(...ranked.map(([sub]) => playerKey(sub)));

    // An account is named before it can score, so a missing name is skipped
    return ranked.flatMap(([, score], i) => {
      const name = names[i];

      return name ? [{ name, score }] : [];
    });
  },
  nameOwner: async (name) =>
    (await redis.hget("names", name.toLowerCase())) ?? undefined,
});
