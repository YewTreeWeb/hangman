// Cloudflare Access service-token headers for Kev and Ollama behind the
// tunnel. Empty unless both are set, so local dev talks to them directly.
export const accessHeaders = (
  env: Record<string, string | undefined> = Bun.env,
): Record<string, string> => {
  const id = env.CF_ACCESS_CLIENT_ID;
  const secret = env.CF_ACCESS_CLIENT_SECRET;

  return id && secret
    ? { "CF-Access-Client-Id": id, "CF-Access-Client-Secret": secret }
    : {};
};
