import { expect, test } from "bun:test";

import { redisCallStore } from "./redisCallStore";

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
    // Understands the options the store uses: PX <ms>, NX, XX and KEEPTTL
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
    // The store's one script: take back a hit only while the counter exists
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
  const store = redisCallStore(redis);

  await store.set("token", call);

  expect(await store.get("token")).toEqual(call);
  expect([...redis.ttls.values()]).toEqual([600_000]);

  await store.delete("token");

  expect(await store.get("token")).toBeUndefined();
});

test("a counter's window starts on its first hit and is not stretched by later ones", async () => {
  const redis = fakeRedis();
  const store = redisCallStore(redis);

  expect(await store.hit("calls:ip", 3_600_000)).toBe(1);

  redis.ttls.clear();

  expect(await store.hit("calls:ip", 3_600_000)).toBe(2);
  expect(redis.ttls.size).toBe(0);
});

test("a released hit no longer counts", async () => {
  const store = redisCallStore(fakeRedis());

  await store.hit("calls:ip", 3_600_000);
  await store.release("calls:ip");

  expect(await store.hit("calls:ip", 3_600_000)).toBe(1);
});

test("a hit taken back after its window ended leaves no counter behind", async () => {
  const redis = fakeRedis();
  const store = redisCallStore(redis);

  await store.hit("calls:ip", 3_600_000);
  redis.expire("calls:ip");
  await store.release("calls:ip");

  expect(redis.values.has("calls:ip")).toBe(false);
  expect(await store.hit("calls:ip", 3_600_000)).toBe(1);
  expect(redis.ttls.get("calls:ip")).toBe(3_600_000);
});

test("updating a Call keeps its TTL and never brings back a deleted one", async () => {
  const redis = fakeRedis();
  const store = redisCallStore(redis);
  const later = { ...call, lastActivity: 9 };

  await store.set("token", call);
  await store.update("token", later);

  expect(await store.get("token")).toEqual(later);
  expect([...redis.ttls.values()]).toEqual([600_000]);

  await store.delete("token");
  await store.update("token", later);

  expect(await store.get("token")).toBeUndefined();
});

test("touching a Call moves its activity on without overwriting its history", async () => {
  const redis = fakeRedis();
  const store = redisCallStore(redis);
  const replied = { ...call, messages: [...call.messages, call.messages[0]!] };

  await store.set("token", call);
  await store.touch("token", 50);
  await store.update("token", { ...replied, lastActivity: 20 });

  expect(await store.get("token")).toEqual({ ...replied, lastActivity: 50 });
  expect([...redis.ttls.values()]).toEqual([600_000, 600_000]);

  await store.delete("token");

  expect(redis.values.size).toBe(0);
});
