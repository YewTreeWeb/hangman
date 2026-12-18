import type { ScoreStorage } from "./scores";

// The RedisClient methods used here, without its overloads, so tests can fake it.
// Bun's client speaks RESP3, where ZRANGE WITHSCORES answers [member, score] pairs.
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

// Where an account's Player Name lives (ADR 0003)
const playerKey = (sub: string) => `player:${sub}`;

// The Leaderboard in Redis (Upstash in production), laid out as ADR 0003
// says: Best Scores in the highscores sorted set keyed by account (sub),
// each account's Player Name under player:<sub>, and the names hash from
// each lowercase Player Name to its sub.
export const redisScoreStorage = (redis: Redis): ScoreStorage => ({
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
  // HSETNX makes the first claim win; a name the account already owns
  // passes, and SET then writes the same name back. The old name is only
  // freed after the new one is held, so a failed claim keeps it.
  // ponytail: if the process dies before HDEL, the old name stays claimed by
  // the account; move the claim into one EVAL script if that ever matters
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
  // GT keeps the higher of the saved score and the Best Score. An account
  // is named before it can score, so an unnamed one records nothing.
  saveScore: async (sub, score) => {
    if (!(await redis.get(playerKey(sub)))) return false;

    if (score <= 0) return true;

    await redis.zadd("highscores", "GT", score, sub);

    return true;
  },
});
