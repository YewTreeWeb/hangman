import { CALL_TTL_MS, type CallRecord, type CallStorage } from "./friend";

type Redis = {
  ping: () => Promise<string>;
  get: (key: string) => Promise<string | null>;
  set: (
    key: string,
    value: string,
    ...options: string[]
  ) => Promise<string | null>;
  del: (...keys: string[]) => Promise<number>;
  incr: (key: string) => Promise<number>;
  eval: (
    script: string,
    keys: number,
    ...keysAndArgs: string[]
  ) => Promise<number>;
};

/**
 * Names the Redis key that holds a Call's record.
 *
 * @param callId - The Call's token.
 * @returns The key, which the smoke test also looks for.
 */
export const callKey = (callId: string) => `call:${callId}`;

const activeKey = (callId: string) => `active:${callId}`;

/**
 * Keeps Call records and per-IP counters in Redis, so limits hold across stateless server instances.
 *
 * @param redis - The Redis client; Upstash in production, a fake in tests.
 * @returns CallStorage backed by Redis.
 */
export const redisCallStorage = (redis: Redis): CallStorage => ({
  ping: async () => {
    await redis.ping();
  },
  get: async (callId) => {
    const [json, active] = await Promise.all([
      redis.get(callKey(callId)),
      redis.get(activeKey(callId)),
    ]);

    if (!json) return undefined;

    const call: CallRecord = JSON.parse(json);

    return {
      ...call,
      lastActivity: Math.max(call.lastActivity, Number(active ?? 0)),
    };
  },
  set: async (callId, call) => {
    await redis.set(
      callKey(callId),
      JSON.stringify(call),
      "PX",
      String(CALL_TTL_MS),
    );
  },
  update: async (callId, call) => {
    await redis.set(callKey(callId), JSON.stringify(call), "XX", "KEEPTTL");
  },
  touch: async (callId, at) => {
    await redis.set(activeKey(callId), String(at), "PX", String(CALL_TTL_MS));
  },
  delete: async (callId) => {
    await redis.del(callKey(callId), activeKey(callId));
  },
  hit: async (key, windowMs) => {
    await redis.set(key, "0", "PX", String(windowMs), "NX");

    return redis.incr(key);
  },
  release: async (key) => {
    await redis.eval(releaseScript, 1, key);
  },
});

const releaseScript = `
if redis.call("EXISTS", KEYS[1]) == 1 then
  return redis.call("DECR", KEYS[1])
end
return 0`;
