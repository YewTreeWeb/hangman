import { CALL_TTL_MS, type CallRecord, type CallStore } from "./friend";

// The RedisClient methods used here, without its overloads, so tests can fake it
type Redis = {
  get: (key: string) => Promise<string | null>;
  set: (
    key: string,
    value: string,
    ...options: string[]
  ) => Promise<string | null>;
  del: (key: string) => Promise<number>;
  incr: (key: string) => Promise<number>;
  decr: (key: string) => Promise<number>;
  pexpire: (key: string, ms: number) => Promise<number>;
};

// Call records and per-IP counters in Redis (Upstash in production), so the
// Message Limit and rate limit hold across stateless server instances.
export const redisCallStore = (redis: Redis): CallStore => ({
  get: async (callId) => {
    const json = await redis.get(`call:${callId}`);

    // SAFETY: only set() and update() below write call: keys, always a JSON CallRecord
    return json ? (JSON.parse(json) as CallRecord) : undefined;
  },
  set: async (callId, call) => {
    await redis.set(
      `call:${callId}`,
      JSON.stringify(call),
      "PX",
      String(CALL_TTL_MS),
    );
  },
  // XX: only if the Call is still there; KEEPTTL: it still dies with its token
  update: async (callId, call) => {
    await redis.set(`call:${callId}`, JSON.stringify(call), "XX", "KEEPTTL");
  },
  delete: async (callId) => {
    await redis.del(`call:${callId}`);
  },
  // ponytail: fixed window; a crash between incr and pexpire leaves a counter
  // with no TTL. Use a Lua script or SET NX PX first if that ever bites.
  hit: async (key, windowMs) => {
    const count = await redis.incr(key);

    if (count === 1) await redis.pexpire(key, windowMs);

    return count;
  },
  release: async (key) => {
    await redis.decr(key);
  },
});
