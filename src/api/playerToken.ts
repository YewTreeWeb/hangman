import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export type VerifyToken = (token: string) => Promise<string | undefined>;

/**
 * Creates a verifier that only trusts RS256 access tokens from this issuer for this audience.
 *
 * @param issuer - The Zitadel issuer URL.
 * @param audience - The game's client ID, which Zitadel puts in aud alongside the project ID.
 * @param keys - The issuer's signing keys; a local key set in tests.
 * @returns A VerifyToken that resolves to the token's sub, or undefined for any invalid token.
 */
export const tokenVerifier =
  (issuer: string, audience: string, keys: JWTVerifyGetKey): VerifyToken =>
  async (token) => {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        audience,
        algorithms: ["RS256"],
      });

      return payload.sub;
    } catch {
      return undefined;
    }
  };

/**
 * Creates a verifier backed by Zitadel's JWKS, which jose fetches on first use and caches.
 *
 * @param issuer - The Zitadel issuer URL.
 * @param audience - The game's client ID.
 * @returns A VerifyToken for Zitadel access tokens.
 */
export const zitadelVerifier = (issuer: string, audience: string) =>
  tokenVerifier(
    issuer,
    audience,
    createRemoteJWKSet(new URL(`${issuer}/oauth/v2/keys`)),
  );
