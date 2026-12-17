import { expect, test } from "bun:test";

import { redisScoreStore } from "./redisScoreStore";

// Just enough of Redis to hold the highscores sorted set and player: names,
// answering as Bun's RESP3 client does. Records each command it was sent.
const fakeRedis = (
  scores: Record<string, number>,
  names: Record<string, string>,
) => {
  const commands: string[] = [];

  return {
    commands,
    // Understands the one sorted-set read the store makes: ZRANGE key 0 stop REV WITHSCORES
    send: async (command: string, args: string[]) => {
      commands.push([command, ...args].join(" "));

      return Object.entries(scores)
        .sort(([, a], [, b]) => b - a)
        .slice(0, Number(args[2]) + 1);
    },
    mget: async (...keys: string[]) => {
      commands.push(["MGET", ...keys].join(" "));

      return keys.map((key) => names[key.replace("player:", "")] ?? null);
    },
    // The names hash, from each lowercase Player Name to its sub
    hget: async (key: string, field: string) => {
      commands.push(["HGET", key, field].join(" "));

      if (key !== "names") return null;

      const owner = Object.entries(names).find(
        ([, name]) => name.toLowerCase() === field,
      );

      return owner?.[0] ?? null;
    },
  };
};

test("the top scores come back highest first with their Player Names", async () => {
  const redis = fakeRedis(
    { a: 40, b: 90, c: 65 },
    { a: "Ann", b: "Bob", c: "Cat" },
  );

  expect(await redisScoreStore(redis).top(2)).toEqual([
    { name: "Bob", score: 90 },
    { name: "Cat", score: 65 },
  ]);
  expect(redis.commands).toEqual([
    "ZRANGE highscores 0 1 REV WITHSCORES",
    "MGET player:b player:c",
  ]);
});

test("a Player Name's owner is found in any letter case", async () => {
  const store = redisScoreStore(fakeRedis({}, { "sub-mat": "Mat" }));

  expect(await store.nameOwner("MaT")).toBe("sub-mat");
  expect(await store.nameOwner("ann")).toBeUndefined();
});

test("an empty Leaderboard reads no names", async () => {
  const redis = fakeRedis({}, {});

  expect(await redisScoreStore(redis).top(10)).toEqual([]);
  expect(redis.commands).toEqual(["ZRANGE highscores 0 9 REV WITHSCORES"]);
});
