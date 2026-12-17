// Vercel Function for the Friend and scores APIs. Vercel serves the built game
// from public/ itself and rewrites /api/friend/*, /api/scores and
// /api/players/* here
// (vercel.json).
// The frozen env holds .env.schema's values, such as the DSN and model URLs.
import "../src/useFrozenEnv";
import "varlock/auto-load";
import "../src/instrument";

import { apiRoutes } from "../src/apiRoutes";

Bun.serve({
  // Vercel overwrites this header with the real client IP, so it can't be spoofed
  routes: apiRoutes("x-vercel-forwarded-for"),
  fetch: () => new Response("Not found", { status: 404 }),
});
