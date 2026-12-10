import { expect, test } from "bun:test";

import { missingEnv } from "./smoke-friend-env";

test("missingEnv lists every required variable that is unset or blank", () => {
  expect(
    missingEnv({ KEV_URL: "https://kev.example", OLLAMA_URL: " " }),
  ).toEqual([
    "KEV_API_KEY",
    "OLLAMA_URL",
    "FISH_API_KEY",
    "REDIS_URL",
    "CALL_TOKEN_SECRET",
  ]);
});

test("missingEnv is empty when everything is set", () => {
  expect(
    missingEnv({
      KEV_URL: "a",
      KEV_API_KEY: "k",
      OLLAMA_URL: "b",
      FISH_API_KEY: "c",
      REDIS_URL: "d",
      CALL_TOKEN_SECRET: "e",
    }),
  ).toEqual([]);
});
