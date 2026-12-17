import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

/**
 * Who a signed-in player is. Access tokens are JWTs from Zitadel (ADR 0003);
 * the account ID (sub) only ever comes from an RS256 token whose issuer,
 * audience and signature check out.
 */

// The sub of a valid token, or undefined for anything else (a guest)
export type VerifyToken = (token: string) => Promise<string | undefined>;

// audience: the game's client ID, which Zitadel puts in aud alongside the
// project ID. keys: the issuer's signing keys, a local key set in tests.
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

// Zitadel's JWKS, fetched on first use and cached by jose
export const zitadelVerifier = (issuer: string, audience: string) =>
  tokenVerifier(
    issuer,
    audience,
    createRemoteJWKSet(new URL(`${issuer}/oauth/v2/keys`)),
  );
