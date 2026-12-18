import type { ScoreStorage } from "./scores";

type Redis = {
  send: (command: "ZRANGE", args: string[]) => Promise<[string, number][]>;
  mget: (...keys: string[]) => Promise<(string | null)[]>;
  get: (key: string) => Promise<string | null>;
  hget: (key: string, field: string) => Promise<string | null>;
  hsetnx: (key: string, field: string, value: string) => Promise<boolean>;
  hdel: (key: string, field: string) => Promise<number>;
  set: (key: string, value: string, get: "GET") => Promise<string | null>;
  zadd: (
    key: string,
    gt: "GT",
    score: number,
    member: string,
  ) => Promise<number>;
};

const playerKey = (sub: string) => `player:${sub}`;

/**
 * Keeps the Leaderboard in Redis as ADR 0003 lays it out: highscores, player:<sub> and names.
 *
 * @param redis - The Redis client; Upstash in production, a fake in tests.
 * @returns ScoreStorage backed by Redis.
 */
export const redisScoreStorage = (redis: Redis): ScoreStorage => ({
  top: async (n) => {
    const ranked = await redis.send("ZRANGE", [
      "highscores",
      "0",
      String(n - 1),
      "REV",
      "WITHSCORES",
    ]);

    if (ranked.length === 0) return [];

    const names = await redis.mget(...ranked.map(([sub]) => playerKey(sub)));

    return ranked.flatMap(([, score], i) => {
      const name = names[i];

      return name ? [{ name, score }] : [];
    });
  },
  nameOwner: async (name) =>
    (await redis.hget("names", name.toLowerCase())) ?? undefined,
  claimName: async (sub, name) => {
    const field = name.toLowerCase();

    if (
      !(await redis.hsetnx("names", field, sub)) &&
      (await redis.hget("names", field)) !== sub
    )
      return false;

    const old = (await redis.set(playerKey(sub), name, "GET"))?.toLowerCase();

    if (old && old !== field) await redis.hdel("names", old);

    return true;
  },
  saveScore: async (sub, score) => {
    if (!(await redis.get(playerKey(sub)))) return false;

    if (score <= 0) return true;

    await redis.zadd("highscores", "GT", score, sub);

    return true;
  },
});
