# Env is loaded through varlock, not Bun's built-in .env loading

Phone a Friend's server holds real secrets (the Fish Audio key, Kev's bearer key, the Cloudflare Access service token, the Redis URL and the Call token secret). Bun would read them from a plaintext `.env` file, so env is loaded through varlock instead. `.env.schema` is committed and declares every variable, which ones are required and which are sensitive. The secret values live in a gitignored `.env.local`, encrypted with the dev Mac's Secure Enclave. varlock validates the env against the schema before the app starts (a missing required value, such as `KEV_URL`, stops it at boot; a missing `KEV_API_KEY` only makes Phone a Friend unavailable, so the rest of the game still runs), and it redacts sensitive values from logs and blocks them from leaving in a response.

`bunfig.toml` sets `env = false`, so Bun no longer reads any `.env` file itself and the schema is the only way in. The `dev`, `start` and `smoke:friend` scripts run under `varlock run --`, which resolves the env and injects it. Their entry files (`src/index.ts` and `scripts/smoke-friend.ts`) also `import "varlock/auto-load"` first: under `varlock run` it reuses the injected env, and it patches `console` and `Response`, so redaction holds at an interactive terminal (where `varlock run` passes output through unredacted) and sensitive values are caught before they are sent. `bun test` and `build` stay unwrapped: tests use fakes and need no secrets, and code owns the defaults for optional variables, so it works without varlock too.

## Considered options

- **Bun's built-in `.env` loading**: no extra dependency, but secrets sit in plaintext on disk, nothing checks that required values are set, and nothing stops a secret reaching a log or a response.
- **varlock as a Bun preload instead of `varlock run`**: varlock's docs call it silent-failing, and Bun's `RedisClient` reads its env at startup, before a preload would have run.

## Consequences

- Decrypting `.env.local` asks for Touch ID, so starting the dev server or the smoke test prompts for it.
- `.env.local` only decrypts on the dev Mac that encrypted it. Vercel cannot use it and needs its own env vars set in the project settings.
- Leak detection only covers responses built through `globalThis.Response` (including `Response.json`, which every server route uses). A bare `new Response(...)` in Bun binds the constructor directly and skips the scan, so server code should not use it for anything that could carry a secret.
