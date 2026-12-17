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
    // Claims a lowercase Player Name for a sub unless it already has an owner
    hsetnx: async (key: string, field: string, value: string) => {
      commands.push(["HSETNX", key, field, value].join(" "));

      const owned = Object.values(names).some(
        (name) => name.toLowerCase() === field,
      );

      if (!owned) names[value] = field;

      return !owned;
    },
    // Understands the one sorted-set write the store makes: ZADD key GT score member
    zadd: async (key: string, gt: "GT", score: number, sub: string) => {
      commands.push(["ZADD", key, gt, score, sub].join(" "));

      scores[sub] = Math.max(scores[sub] ?? score, score);

      return 0;
    },
    set: async (key: string, value: string) => {
      commands.push(["SET", key, value].join(" "));
      names[key.replace("player:", "")] = value;

      return "OK" as const;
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

test("a free Player Name is claimed for the account", async () => {
  const redis = fakeRedis({}, {});
  const store = redisScoreStore(redis);

  expect(await store.claimName("sub-mat", "Mat")).toBe(true);
  expect(redis.commands).toEqual([
    "HSETNX names mat sub-mat",
    "SET player:sub-mat Mat",
  ]);
  expect(await store.nameOwner("MAT")).toBe("sub-mat");
});

test("claiming a name the account already owns succeeds", async () => {
  const store = redisScoreStore(fakeRedis({}, { "sub-mat": "Mat" }));

  expect(await store.claimName("sub-mat", "Mat")).toBe(true);
  expect(await store.nameOwner("mat")).toBe("sub-mat");
});

test("a name another account owns cannot be claimed", async () => {
  const redis = fakeRedis({}, { "sub-ann": "Mat" });
  const store = redisScoreStore(redis);

  expect(await store.claimName("sub-mat", "mAt")).toBe(false);
  expect(await store.nameOwner("mat")).toBe("sub-ann");
  expect(redis.commands).not.toContain("SET player:sub-mat mAt");
});

test("a saved score replaces the Best Score only when higher", async () => {
  const redis = fakeRedis({ "sub-mat": 50 }, { "sub-mat": "Mat" });
  const store = redisScoreStore(redis);

  await store.saveScore("sub-mat", 80);
  await store.saveScore("sub-mat", 20);

  expect(redis.commands).toEqual([
    "ZADD highscores GT 80 sub-mat",
    "ZADD highscores GT 20 sub-mat",
  ]);
  expect(await store.top(1)).toEqual([{ name: "Mat", score: 80 }]);
});
