import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

/**
 * Who a signed-in player is. Access tokens are JWTs from Zitadel (ADR 0003);
 * the account ID (sub) only ever comes from a token whose issuer and
 * signature check out.
 */

// The sub of a valid token, or undefined for anything else (a guest)
export type VerifyToken = (token: string) => Promise<string | undefined>;

// keys: the issuer's signing keys, a local key set in tests
export const tokenVerifier =
  (issuer: string, keys: JWTVerifyGetKey): VerifyToken =>
  async (token) => {
    try {
      const { payload } = await jwtVerify(token, keys, { issuer });

      return payload.sub;
    } catch {
      return undefined;
    }
  };

// Zitadel's JWKS, fetched on first use and cached by jose
export const zitadelVerifier = (issuer: string) =>
  tokenVerifier(issuer, createRemoteJWKSet(new URL(`${issuer}/oauth/v2/keys`)));
