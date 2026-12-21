const ISSUER = "BUN_PUBLIC_ZITADEL_ISSUER";
const CLIENT_ID = "BUN_PUBLIC_ZITADEL_CLIENT_ID";

/**
 * Reads the Zitadel sign-in settings the browser bundle needs.
 *
 * @param env - The bundle's public environment, process.env in the app.
 * @returns The Zitadel issuer URL and the game's client ID.
 * @throws {Error} When either variable is unset, naming every one that is missing.
 */
export const zitadelSettings = (env: Record<string, string | undefined>) => {
  const issuer = env[ISSUER];
  const clientId = env[CLIENT_ID];

  if (issuer && clientId) return { issuer, clientId };

  const missing = [ISSUER, CLIENT_ID].filter((name) => !env[name]);

  throw new Error(`Missing environment variable(s): ${missing.join(", ")}`);
};
