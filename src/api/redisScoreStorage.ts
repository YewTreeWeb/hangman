import type { ScoreStorage } from "./scores";

type Redis = {
  send: (command: "ZRANGE", args: string[]) => Promise<[string, number][]>;
  mget: (...keys: string[]) => Promise<(string | null)[]>;
  get: (key: string) => Promise<string | null>;
  hget: (key: string, field: string) => Promise<string | null>;
  eval: (
    script: string,
    keys: number,
    ...keysAndArgs: string[]
  ) => Promise<number>;
  zadd: (
    key: string,
    gt: "GT",
    score: number,
    member: string,
  ) => Promise<number>;
};

const playerKey = (sub: string) => `player:${sub}`;

const claimScript = `
if redis.call("HSETNX", KEYS[1], ARGV[1], ARGV[2]) == 0
  and redis.call("HGET", KEYS[1], ARGV[1]) ~= ARGV[2] then
  return 0
end
local old = redis.call("SET", KEYS[2], ARGV[3], "GET")
if old then
  local oldField = string.lower(old)
  if oldField ~= ARGV[1] and redis.call("HGET", KEYS[1], oldField) == ARGV[2] then
    redis.call("HDEL", KEYS[1], oldField)
  end
end
return 1
`;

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
  claimName: async (sub, name) =>
    (await redis.eval(
      claimScript,
      2,
      "names",
      playerKey(sub),
      name.toLowerCase(),
      sub,
      name,
    )) === 1,
  saveScore: async (sub, score) => {
    if (!(await redis.get(playerKey(sub)))) return false;

    if (score <= 0) return true;

    await redis.zadd("highscores", "GT", score, sub);

    return true;
  },
});
