// Vercel entry (Bun framework preset). Vercel serves the built game from
// public/ itself, so this server only answers the Friend API.
// varlock loads .env.schema first: it holds the DSN and model URLs.
import "varlock/auto-load";
import "./instrument";

import { friendRoutes } from "./friendRoutes";

Bun.serve({
  // Vercel overwrites this header with the real client IP, so it can't be spoofed
  routes: friendRoutes("x-vercel-forwarded-for"),
  fetch: () => new Response("Not found", { status: 404 }),
});
