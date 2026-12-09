import { expect, test } from "bun:test";

import { accessHeaders, missingEnv } from "./smoke-friend";

test("missingEnv lists every required variable that is unset or blank", () => {
  expect(
    missingEnv({ KEV_URL: "https://kev.example", OLLAMA_URL: " " }),
  ).toEqual(["OLLAMA_URL", "FISH_API_KEY", "REDIS_URL", "CALL_TOKEN_SECRET"]);
});

test("missingEnv is empty when everything is set", () => {
  expect(
    missingEnv({
      KEV_URL: "a",
      OLLAMA_URL: "b",
      FISH_API_KEY: "c",
      REDIS_URL: "d",
      CALL_TOKEN_SECRET: "e",
    }),
  ).toEqual([]);
});

test("accessHeaders sends the Cloudflare Access service token when both halves are set", () => {
  expect(
    accessHeaders({
      CF_ACCESS_CLIENT_ID: "id",
      CF_ACCESS_CLIENT_SECRET: "shh",
    }),
  ).toEqual({ "CF-Access-Client-Id": "id", "CF-Access-Client-Secret": "shh" });
});

test("accessHeaders sends nothing without a complete service token", () => {
  expect(accessHeaders({ CF_ACCESS_CLIENT_ID: "id" })).toEqual({});
});
