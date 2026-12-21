import { beforeEach, describe, expect, test } from "bun:test";

import { RedisClient } from "bun";

import type { CallRecord } from "./friend";
import { redisCallStorage } from "./redisCallStorage";
import { redisScoreStorage } from "./redisScoreStorage";

const url = Bun.env.REDIS_TEST_URL;

const call: CallRecord = {
  friend: "Sarah",
  voice: "voice-1",
  messages: [{ role: "assistant", content: "Hello?" }],
  lastActivity: 1,
};

describe.skipIf(!url)("against a real Redis (REDIS_TEST_URL)", () => {
  const redis = new RedisClient(url ?? "redis://localhost:6379/15");
  const scores = redisScoreStorage(redis);
  const calls = redisCallStorage(redis);

  beforeEach(async () => {
    await redis.send("FLUSHDB", []);
  });

  test("a claimed name belongs to its account and no other", async () => {
    expect(await scores.claimName("sub-a", "Mat")).toBe(true);
    expect(await scores.claimName("sub-b", "mat")).toBe(false);
    expect(await scores.nameOwner("MAT")).toBe("sub-a");
  });

  test("renaming frees the old name for another account", async () => {
    await scores.claimName("sub-a", "Mat");
    await scores.claimName("sub-a", "Matty");

    expect(await scores.nameOwner("mat")).toBeUndefined();
    expect(await scores.claimName("sub-b", "Mat")).toBe(true);
  });

  test("a rename racing a re-claim of the old name keeps the names consistent", async () => {
    await scores.claimName("sub-a", "Ann");

    await Promise.all([
      scores.claimName("sub-a", "Bob"),
      scores.claimName("sub-a", "Ann"),
    ]);

    const held = await redis.get("player:sub-a");

    expect(held).not.toBeNull();
    expect(await scores.nameOwner(held ?? "")).toBe("sub-a");
    expect(await scores.claimName("sub-b", held ?? "")).toBe(false);
  });

  test("the Leaderboard keeps each account's best score, highest first", async () => {
    await scores.claimName("sub-a", "Ann");
    await scores.claimName("sub-b", "Bob");
    await scores.saveScore("sub-a", 50);
    await scores.saveScore("sub-b", 80);
    await scores.saveScore("sub-a", 30);

    expect(await scores.top(10)).toEqual([
      { name: "Bob", score: 80 },
      { name: "Ann", score: 50 },
    ]);
  });

  test("an empty Leaderboard is empty", async () => {
    expect(await scores.top(10)).toEqual([]);
  });

  test("a released hit no longer counts, and an expired counter is not revived", async () => {
    expect(await calls.hit("rate:ip", 60_000)).toBe(1);
    expect(await calls.hit("rate:ip", 60_000)).toBe(2);
    await calls.release("rate:ip");
    expect(await calls.hit("rate:ip", 60_000)).toBe(2);

    await calls.release("gone:ip");
    expect(await redis.exists("gone:ip")).toBe(false);
  });

  test("an update keeps the Call's expiry and never brings back a deleted Call", async () => {
    await calls.set("call-1", call);
    const ttl = await redis.pttl("call:call-1");

    await calls.update("call-1", { ...call, lastActivity: 2 });
    expect(await redis.pttl("call:call-1")).toBeLessThanOrEqual(ttl);
    expect(await redis.pttl("call:call-1")).toBeGreaterThan(0);

    await calls.delete("call-1");
    await calls.update("call-1", call);
    expect(await calls.get("call-1")).toBeUndefined();
  });

  test("touching a Call moves its activity on and keeps its history", async () => {
    await calls.set("call-2", call);
    await calls.touch("call-2", 99);

    expect(await calls.get("call-2")).toEqual({ ...call, lastActivity: 99 });
  });
});
