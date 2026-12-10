// Kept apart from smoke-friend.ts so its test can import it without running
// that entry's varlock auto-load, which would need the real secrets.
export type Env = Partial<Record<string, string>>;

const required = [
  "KEV_URL",
  "KEV_API_KEY",
  "OLLAMA_URL",
  "FISH_API_KEY",
  "REDIS_URL",
  "CALL_TOKEN_SECRET",
];

export const missingEnv = (env: Env) =>
  required.filter((name) => !env[name]?.trim());
