import { expect, test } from "bun:test";

import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";

import { tokenVerifier } from "./playerToken";

const ISSUER = "https://zitadel.test";

const CLIENT_ID = "404225282187266768";

// A key set standing in for Zitadel's JWKS, and one it doesn't know about
const zitadel = await generateKeyPair("RS256");
const stranger = await generateKeyPair("RS256");

const verify = tokenVerifier(
  ISSUER,
  CLIENT_ID,
  createLocalJWKSet({
    keys: [{ ...(await exportJWK(zitadel.publicKey)), kid: "k1" }],
  }),
);

const token = ({
  issuer = ISSUER,
  expires = "5m",
  key = zitadel.privateKey,
  // Zitadel puts the project ID and the project's client IDs in aud
  audience = ["404225000000000000", CLIENT_ID],
}: {
  issuer?: string;
  audience?: string[];
  expires?: string | number;
  key?: CryptoKey;
} = {}) =>
  new SignJWT()
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setSubject("player-1")
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(key);

test("a valid token gives its account ID", async () => {
  expect(await verify(await token())).toBe("player-1");
});

test("an expired token is rejected", async () => {
  const anHourAgo = Math.floor(Date.now() / 1000) - 3600;

  expect(await verify(await token({ expires: anHourAgo }))).toBeUndefined();
});

test("a token from another issuer is rejected", async () => {
  expect(
    await verify(await token({ issuer: "https://evil.test" })),
  ).toBeUndefined();
});

test("a token with a bad signature is rejected", async () => {
  expect(
    await verify(await token({ key: stranger.privateKey })),
  ).toBeUndefined();
});

test("a token meant for another app is rejected", async () => {
  expect(
    await verify(await token({ audience: ["404225000000000000"] })),
  ).toBeUndefined();
});

test("something that isn't a token is rejected", async () => {
  expect(await verify("not-a-jwt")).toBeUndefined();
});
