const signature = (secret: string, payload: string) =>
  new Bun.CryptoHasher("sha256", secret).update(payload).digest("base64url");

/**
 * Signs a new Call token of the form `<id>.<expiresAt>.<signature>`.
 *
 * @param secret - The HMAC-SHA256 key every server instance shares.
 * @param expiresAt - When the token stops being valid, in epoch milliseconds.
 * @returns The signed token, with a fresh random Call ID.
 */
export const signCallToken = (secret: string, expiresAt: number) => {
  const payload = `${crypto.randomUUID()}.${expiresAt}`;

  return `${payload}.${signature(secret, payload)}`;
};

/**
 * Checks a Call token's signature in constant time, then its expiry, before any storage lookup.
 *
 * @param secret - The HMAC-SHA256 key the token was signed with.
 * @param token - The token the browser sent.
 * @param now - The current time in epoch milliseconds.
 * @returns True only for a token this secret signed that is still in date.
 */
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
