/**
 * Phone a Friend smoke test: one real Call against the real services
 * (Kev and Ollama on Rindr through the tunnel, Fish Audio TTS, Redis).
 * Not part of `bun test`, and it uses some of Fish Audio's fair-use TTS
 * allowance and one of the five Calls per IP per hour.
 *
 *   bun run dev          # in one terminal
 *   bun run smoke:friend # in another, from the same directory
 *
 * Both scripts load env through varlock (.env.schema plus .env.local).
 * Required: KEV_URL, KEV_API_KEY, OLLAMA_URL, FISH_API_KEY, REDIS_URL,
 * CALL_TOKEN_SECRET. Optional: OLLAMA_MODEL
 * (default llama3.2), CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET (the
 * Cloudflare Access service token, needed for the tunnel hostnames), and
 * SMOKE_URL for the running server (default http://localhost:3000).
 * Each step prints PASS or FAIL; the first FAIL exits 1.
 */
// First import, as in src/index.ts: redacts secrets from what this prints
import "varlock/auto-load";

import { main } from "./smoke-friend-main";

process.exit(await main(Bun.env));
