import { CALL_TTL_MS, type CallRecord, type CallStorage } from "./friend";

// The RedisClient methods used here, without its overloads, so tests can fake it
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

// Where a Call's record lives; the smoke test looks for it too
export const callKey = (callId: string) => `call:${callId}`;

const activeKey = (callId: string) => `active:${callId}`;

// Call records and per-IP counters in Redis (Upstash in production), so the
// Message Limit and rate limit hold across stateless server instances.
// touch() writes lastActivity to its own active: key, so it never overwrites
// an exchange saved at the same time; get() takes the later time.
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

    // SAFETY: only set() and update() below write call: keys, always a JSON CallRecord
    const call = JSON.parse(json) as CallRecord;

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
  // XX: only if the Call is still there; KEEPTTL: it still dies with its token
  update: async (callId, call) => {
    await redis.set(callKey(callId), JSON.stringify(call), "XX", "KEEPTTL");
  },
  touch: async (callId, at) => {
    await redis.set(activeKey(callId), String(at), "PX", String(CALL_TTL_MS));
  },
  delete: async (callId) => {
    await redis.del(callKey(callId), activeKey(callId));
  },
  // Fixed window: the counter is created with its TTL, and INCR keeps it
  hit: async (key, windowMs) => {
    await redis.set(key, "0", "PX", String(windowMs), "NX");

    return redis.incr(key);
  },
  // A bare DECR on a counter whose window has ended would create one at -1
  // with no TTL, so this only decrements a counter that still exists
  release: async (key) => {
    await redis.eval(releaseScript, 1, key);
  },
});

const releaseScript = `
if redis.call("EXISTS", KEYS[1]) == 1 then
  return redis.call("DECR", KEYS[1])
end
return 0`;
