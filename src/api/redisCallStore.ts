import { CALL_TTL_MS, type CallRecord, type CallStore } from "./friend";

// The RedisClient methods used here, without its overloads, so tests can fake it
type Redis = {
  get: (key: string) => Promise<string | null>;
  set: (
    key: string,
    value: string,
    ...options: string[]
  ) => Promise<string | null>;
  del: (...keys: string[]) => Promise<number>;
  incr: (key: string) => Promise<number>;
  decr: (key: string) => Promise<number>;
  pexpire: (key: string, ms: number) => Promise<number>;
};

// Call records and per-IP counters in Redis (Upstash in production), so the
// Message Limit and rate limit hold across stateless server instances.
// touch() writes lastActivity to its own active: key, so a recording's
// activity never overwrites a reply's history; get() takes the later time.
export const redisCallStore = (redis: Redis): CallStore => ({
  get: async (callId) => {
    const [json, active] = await Promise.all([
      redis.get(`call:${callId}`),
      redis.get(`active:${callId}`),
    ]);

    if (!json) return undefined;

    // SAFETY: only set() and update() below write call: keys, always a JSON CallRecord
    const call = JSON.parse(json) as CallRecord;

    return {
      ...call,
      lastActivity: Math.max(call.lastActivity, Number(active ?? 0)),
    };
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
    await redis.del(`call:${callId}`, `active:${callId}`);
  },
  // ponytail: fixed window; a crash between incr and pexpire leaves a counter
  // with no TTL. Use a Lua script or SET NX PX first if that ever bites.
  touch: async (callId, at) => {
    await redis.set(`active:${callId}`, String(at), "PX", String(CALL_TTL_MS));
  },
  hit: async (key, windowMs) => {
    const count = await redis.incr(key);

    if (count === 1) await redis.pexpire(key, windowMs);

    return count;
  },
  release: async (key) => {
    await redis.decr(key);
  },
});
