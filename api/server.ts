// Vercel Function for the Friend API. Vercel serves the built game from
// public/ itself and rewrites /api/friend/* here (vercel.json).
// The frozen env holds .env.schema's values, such as the DSN and model URLs.
import "../src/useFrozenEnv";
import "varlock/auto-load";
import "../src/instrument";

import { friendRoutes } from "../src/friendRoutes";

Bun.serve({
  // Vercel overwrites this header with the real client IP, so it can't be spoofed
  routes: friendRoutes("x-vercel-forwarded-for"),
  fetch: () => new Response("Not found", { status: 404 }),
});
