import { expect, test } from "bun:test";

import { accessHeaders } from "./cloudflareAccess";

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

test("accessHeaders sends nothing when the token is unset", () => {
  expect(accessHeaders({})).toEqual({});
});
