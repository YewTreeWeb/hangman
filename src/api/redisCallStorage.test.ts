import { expect, test } from "bun:test";

import { redisCallStorage } from "./redisCallStorage";

// Just enough of Redis to hold strings and the TTL each key was given
const fakeRedis = () => {
  const values = new Map<string, string>();
  const ttls = new Map<string, number>();

  const decr = async (key: string) => {
    const count = Number(values.get(key) ?? 0) - 1;

    values.set(key, String(count));

    return count;
  };

  return {
    ttls,
    values,
    // What Redis does when a key's TTL runs out
    expire: (key: string) => {
      values.delete(key);
      ttls.delete(key);
    },
    ping: async () => "PONG",
    get: async (key: string) => values.get(key) ?? null,
    // Understands the options the storage uses: PX <ms>, NX, XX and KEEPTTL
    set: async (key: string, value: string, ...options: string[]) => {
      if (options.includes("XX") && !values.has(key)) return null;

      if (options.includes("NX") && values.has(key)) return null;

      values.set(key, value);

      if (options[0] === "PX") ttls.set(key, Number(options[1]));
      else if (!options.includes("KEEPTTL")) ttls.delete(key);

      return "OK";
    },
    del: async (...keys: string[]) =>
      keys.filter((key) => values.delete(key)).length,
    incr: async (key: string) => {
      const count = Number(values.get(key) ?? 0) + 1;

      values.set(key, String(count));

      return count;
    },
    // The storage's one script: take back a hit only while the counter exists
    eval: async (_script: string, _keys: number, key: string) =>
      values.has(key) ? decr(key) : 0,
  };
};

const call = {
  friend: "Ellie",
  voice: "v1",
  messages: [{ role: "system" as const, content: "Hi" }],
  lastActivity: 5,
};

test("a Call is stored with a 10-minute TTL and read back intact", async () => {
  const redis = fakeRedis();
  const storage = redisCallStorage(redis);

  await storage.set("token", call);

  expect(await storage.get("token")).toEqual(call);
  expect([...redis.ttls.values()]).toEqual([600_000]);

  await storage.delete("token");

  expect(await storage.get("token")).toBeUndefined();
});

test("a counter's window starts on its first hit and is not stretched by later ones", async () => {
  const redis = fakeRedis();
  const storage = redisCallStorage(redis);

  expect(await storage.hit("calls:ip", 3_600_000)).toBe(1);

  redis.ttls.clear();

  expect(await storage.hit("calls:ip", 3_600_000)).toBe(2);
  expect(redis.ttls.size).toBe(0);
});

test("a released hit no longer counts", async () => {
  const storage = redisCallStorage(fakeRedis());

  await storage.hit("calls:ip", 3_600_000);
  await storage.release("calls:ip");

  expect(await storage.hit("calls:ip", 3_600_000)).toBe(1);
});

test("a hit taken back after its window ended leaves no counter behind", async () => {
  const redis = fakeRedis();
  const storage = redisCallStorage(redis);

  await storage.hit("calls:ip", 3_600_000);
  redis.expire("calls:ip");
  await storage.release("calls:ip");

  expect(redis.values.has("calls:ip")).toBe(false);
  expect(await storage.hit("calls:ip", 3_600_000)).toBe(1);
  expect(redis.ttls.get("calls:ip")).toBe(3_600_000);
});

test("updating a Call keeps its TTL and never brings back a deleted one", async () => {
  const redis = fakeRedis();
  const storage = redisCallStorage(redis);
  const later = { ...call, lastActivity: 9 };

  await storage.set("token", call);
  await storage.update("token", later);

  expect(await storage.get("token")).toEqual(later);
  expect([...redis.ttls.values()]).toEqual([600_000]);

  await storage.delete("token");
  await storage.update("token", later);

  expect(await storage.get("token")).toBeUndefined();
});

test("touching a Call moves its activity on without overwriting its history", async () => {
  const redis = fakeRedis();
  const storage = redisCallStorage(redis);
  const replied = { ...call, messages: [...call.messages, call.messages[0]!] };

  await storage.set("token", call);
  await storage.touch("token", 50);
  await storage.update("token", { ...replied, lastActivity: 20 });

  expect(await storage.get("token")).toEqual({ ...replied, lastActivity: 50 });
  expect([...redis.ttls.values()]).toEqual([600_000, 600_000]);

  await storage.delete("token");

  expect(redis.values.size).toBe(0);
});
