/**
 * Signed Call tokens: `<id>.<expiresAt>.<signature>`. The server checks the
 * signature and expiry before touching the storage, so a forged or stale token
 * never costs a lookup.
 */

// HMAC-SHA256 through Bun's native hasher (the second argument makes it an HMAC)
const signature = (secret: string, payload: string) =>
  new Bun.CryptoHasher("sha256", secret).update(payload).digest("base64url");

export const signCallToken = (secret: string, expiresAt: number) => {
  const payload = `${crypto.randomUUID()}.${expiresAt}`;

  return `${payload}.${signature(secret, payload)}`;
};

// True only for a token this secret signed that is still in date
export const verifyCallToken = (secret: string, token: string, now: number) => {
  const [id, expiresAt, given = ""] = token.split(".");
  const expected = Buffer.from(signature(secret, `${id}.${expiresAt}`));
  const actual = Buffer.from(given);

  return (
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected) &&
    now < Number(expiresAt)
  );
};
