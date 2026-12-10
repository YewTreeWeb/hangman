/**
 * Phone a Friend smoke test: one real Call against the real services
 * (Kev and Ollama on Rindr through the tunnel, Fish Audio TTS, Redis).
 * Not part of `bun test`, and it uses some of Fish Audio's fair-use TTS
 * allowance and one of the five Calls per IP per hour.
 *
 *   bun run dev          # in one terminal
 *   bun run smoke:friend # in another, from the same directory
 *
 * Both scripts load env through varlock (.env.schema plus .env.local); the
 * variables it needs are `required` in smoke-friend-main.ts. Each step prints
 * PASS or FAIL; the first FAIL exits 1.
 */
// First import, as in src/index.ts: redacts secrets from what this prints
import "varlock/auto-load";

import { main } from "./smoke-friend-main";

process.exit(await main(Bun.env));
