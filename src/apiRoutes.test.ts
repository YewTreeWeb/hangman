import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";

import { apiRoutes } from "./apiRoutes";

const keys = [
  "REDIS_URL",
  "CALL_TOKEN_SECRET",
  "KEV_URL",
  "OLLAMA_URL",
  "KEV_API_KEY",
] as const;

let saved: Partial<Record<(typeof keys)[number], string>> = {};

beforeEach(() => {
  saved = Object.fromEntries(keys.map((key) => [key, Bun.env[key]]));

  for (const key of keys) delete Bun.env[key];

  Bun.env.KEV_URL = "http://kev.test";
  Bun.env.OLLAMA_URL = "http://llm.test";
  Bun.env.KEV_API_KEY = "kev-key";
});

afterEach(() => {
  for (const key of keys)
    if (saved[key] === undefined) delete Bun.env[key];
    else Bun.env[key] = saved[key];
});

test("serves every Friend API route and the scores routes", () => {
  expect(Object.keys(apiRoutes()).sort()).toEqual([
    "/api/friend/activity",
    "/api/friend/hang-up",
    "/api/friend/message",
    "/api/friend/start",
    "/api/friend/status",
    "/api/players",
    "/api/players/:name",
    "/api/scores",
  ]);
});

test("serves scores from Redis alongside Calls when REDIS_URL is set", () => {
  Bun.env.REDIS_URL = "redis://redis.test";
  Bun.env.CALL_TOKEN_SECRET = "secret";

  expect(Object.keys(apiRoutes())).toContain("/api/scores");
});

test("Calls in Redis need a shared CALL_TOKEN_SECRET", () => {
  Bun.env.REDIS_URL = "redis://redis.test";

  expect(() => apiRoutes()).toThrow("CALL_TOKEN_SECRET");
});

test("stops without the model URLs", () => {
  Bun.env.OLLAMA_URL = "";

  expect(() => apiRoutes()).toThrow("KEV_URL and OLLAMA_URL");
});

test("warns, but still serves, without a Kev key", () => {
  delete Bun.env.KEV_API_KEY;
  const warn = spyOn(console, "warn").mockImplementation(() => {});

  expect(Object.keys(apiRoutes())).toContain("/api/friend/start");
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("KEV_API_KEY"));
  warn.mockRestore();
});
