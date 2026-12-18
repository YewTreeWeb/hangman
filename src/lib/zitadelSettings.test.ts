import { expect, test } from "bun:test";

import { zitadelSettings } from "./zitadelSettings";

test("both settings set gives the issuer and client ID", () => {
  expect(
    zitadelSettings({
      BUN_PUBLIC_ZITADEL_ISSUER: "https://zitadel.test",
      BUN_PUBLIC_ZITADEL_CLIENT_ID: "hangman",
    }),
  ).toEqual({ issuer: "https://zitadel.test", clientId: "hangman" });
});

test.each([
  [{ BUN_PUBLIC_ZITADEL_CLIENT_ID: "hangman" }, "BUN_PUBLIC_ZITADEL_ISSUER"],
  [
    { BUN_PUBLIC_ZITADEL_ISSUER: "https://zitadel.test" },
    "BUN_PUBLIC_ZITADEL_CLIENT_ID",
  ],
  [{}, "BUN_PUBLIC_ZITADEL_ISSUER, BUN_PUBLIC_ZITADEL_CLIENT_ID"],
  [
    { BUN_PUBLIC_ZITADEL_ISSUER: "", BUN_PUBLIC_ZITADEL_CLIENT_ID: "" },
    "BUN_PUBLIC_ZITADEL_ISSUER, BUN_PUBLIC_ZITADEL_CLIENT_ID",
  ],
])("a missing setting stops start-up and names it (%p)", (env, named) => {
  expect(() => zitadelSettings(env)).toThrow(
    `Missing environment variable(s): ${named}`,
  );
});
