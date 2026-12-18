import { expect, test } from "bun:test";

import { redisScoreStorage } from "./redisScoreStorage";

const fakeRedis = (
  scores: Record<string, number>,
  names: Record<string, string>,
) => {
  const commands: string[] = [];

  const hash = new Map(
    Object.entries(names).map(([sub, name]) => [name.toLowerCase(), sub]),
  );

  return {
    commands,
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
    get: async (key: string) => {
      commands.push(["GET", key].join(" "));

      return names[key.replace("player:", "")] ?? null;
    },
    hget: async (key: string, field: string) => {
      commands.push(["HGET", key, field].join(" "));

      return hash.get(field) ?? null;
    },
    zadd: async (key: string, gt: "GT", score: number, sub: string) => {
      commands.push(["ZADD", key, gt, score, sub].join(" "));

      scores[sub] = Math.max(scores[sub] ?? score, score);

      return 0;
    },
    eval: async (
      _script: string,
      _keys: number,
      namesKey: string,
      player: string,
      field: string,
      sub: string,
      name: string,
    ) => {
      commands.push(["HSETNX", namesKey, field, sub].join(" "));

      const isClaimed = !hash.has(field);

      if (isClaimed) hash.set(field, sub);

      if (!isClaimed) {
        commands.push(["HGET", namesKey, field].join(" "));

        if (hash.get(field) !== sub) return 0;
      }

      commands.push(["SET", player, name, "GET"].join(" "));

      const owner = player.replace("player:", "");
      const oldField = names[owner]?.toLowerCase();

      names[owner] = name;

      if (!oldField || oldField === field) return 1;

      commands.push(["HGET", namesKey, oldField].join(" "));

      if (hash.get(oldField) !== sub) return 1;

      commands.push(["HDEL", namesKey, oldField].join(" "));
      hash.delete(oldField);

      return 1;
    },
  };
};

test("the top scores come back highest first with their Player Names", async () => {
  const redis = fakeRedis(
    { a: 40, b: 90, c: 65 },
    { a: "Ann", b: "Bob", c: "Cat" },
  );

  expect(await redisScoreStorage(redis).top(2)).toEqual([
    { name: "Bob", score: 90 },
    { name: "Cat", score: 65 },
  ]);
  expect(redis.commands).toEqual([
    "ZRANGE highscores 0 1 REV WITHSCORES",
    "MGET player:b player:c",
  ]);
});

test("a Player Name's owner is found in any letter case", async () => {
  const storage = redisScoreStorage(fakeRedis({}, { "sub-mat": "Mat" }));

  expect(await storage.nameOwner("MaT")).toBe("sub-mat");
  expect(await storage.nameOwner("ann")).toBeUndefined();
});

test("an empty Leaderboard reads no names", async () => {
  const redis = fakeRedis({}, {});

  expect(await redisScoreStorage(redis).top(10)).toEqual([]);
  expect(redis.commands).toEqual(["ZRANGE highscores 0 9 REV WITHSCORES"]);
});

test("a free Player Name is claimed for the account", async () => {
  const redis = fakeRedis({}, {});
  const storage = redisScoreStorage(redis);

  expect(await storage.claimName("sub-mat", "Mat")).toBe(true);
  expect(redis.commands).toEqual([
    "HSETNX names mat sub-mat",
    "SET player:sub-mat Mat GET",
  ]);
  expect(await storage.nameOwner("MAT")).toBe("sub-mat");
});

test("claiming a name the account already owns succeeds", async () => {
  const storage = redisScoreStorage(fakeRedis({}, { "sub-mat": "Mat" }));

  expect(await storage.claimName("sub-mat", "Mat")).toBe(true);
  expect(await storage.nameOwner("mat")).toBe("sub-mat");
});

test("a name another account owns cannot be claimed", async () => {
  const redis = fakeRedis({}, { "sub-ann": "Mat" });
  const storage = redisScoreStorage(redis);

  expect(await storage.claimName("sub-mat", "mAt")).toBe(false);
  expect(await storage.nameOwner("mat")).toBe("sub-ann");
  expect(redis.commands).not.toContain("SET player:sub-mat mAt GET");
});

test("claiming a new name renames the account and frees the old name", async () => {
  const storage = redisScoreStorage(
    fakeRedis({ "sub-mat": 70 }, { "sub-mat": "Mat" }),
  );

  expect(await storage.claimName("sub-mat", "Matty")).toBe(true);
  expect(await storage.nameOwner("matty")).toBe("sub-mat");
  expect(await storage.nameOwner("mat")).toBeUndefined();
  expect(await storage.top(10)).toEqual([{ name: "Matty", score: 70 }]);
});

test("a failed claim keeps the account's old name", async () => {
  const redis = fakeRedis({}, { "sub-mat": "Mat", "sub-ann": "Ann" });
  const storage = redisScoreStorage(redis);

  expect(await storage.claimName("sub-mat", "ann")).toBe(false);
  expect(await storage.nameOwner("mat")).toBe("sub-mat");
  expect(redis.commands).not.toContain("HDEL names mat");
});

test("changing only the letter case keeps the name claimed", async () => {
  const redis = fakeRedis({}, { "sub-mat": "Mat" });
  const storage = redisScoreStorage(redis);

  expect(await storage.claimName("sub-mat", "MAT")).toBe(true);
  expect(await storage.nameOwner("mat")).toBe("sub-mat");
  expect(redis.commands).not.toContain("HDEL names mat");
});

test("a saved score replaces the Best Score only when higher", async () => {
  const redis = fakeRedis({ "sub-mat": 50 }, { "sub-mat": "Mat" });
  const storage = redisScoreStorage(redis);

  await storage.saveScore("sub-mat", 80);
  await storage.saveScore("sub-mat", 20);

  expect(redis.commands).toEqual([
    "GET player:sub-mat",
    "ZADD highscores GT 80 sub-mat",
    "GET player:sub-mat",
    "ZADD highscores GT 20 sub-mat",
  ]);
  expect(await storage.top(1)).toEqual([{ name: "Mat", score: 80 }]);
});

test("an account without a Player Name saves no score", async () => {
  const redis = fakeRedis({}, {});

  expect(await redisScoreStorage(redis).saveScore("sub-mat", 80)).toBe(false);
  expect(redis.commands).toEqual(["GET player:sub-mat"]);
});

test("a game that scored 0 is not recorded", async () => {
  const redis = fakeRedis({}, { "sub-mat": "Mat" });

  expect(await redisScoreStorage(redis).saveScore("sub-mat", 0)).toBe(true);
  expect(redis.commands).toEqual(["GET player:sub-mat"]);
});

test("re-claiming the old name while renaming in another tab keeps the names consistent", async () => {
  const storage = redisScoreStorage(fakeRedis({}, { "sub-mat": "Ann" }));

  await Promise.all([
    storage.claimName("sub-mat", "Bob"),
    storage.claimName("sub-mat", "Ann"),
  ]);

  expect(await storage.nameOwner("ann")).toBe("sub-mat");
  expect(await storage.nameOwner("bob")).toBeUndefined();
  expect(await storage.claimName("sub-cat", "Ann")).toBe(false);
});
