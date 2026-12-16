// Vercel entry (Bun framework preset). It sits in the root because Vercel
// takes the first of app, index, server, src/app, src/index, src/server, and
// src/index.ts is the local server. Vercel serves the built game from
// public/ itself, so this server only answers the Friend API.
// varlock loads .env.schema first: it holds the DSN and model URLs.
import "varlock/auto-load";
import "./src/instrument";

import { friendRoutes } from "./src/friendRoutes";

Bun.serve({
  // Vercel overwrites this header with the real client IP, so it can't be spoofed
  routes: friendRoutes("x-vercel-forwarded-for"),
  fetch: () => new Response("Not found", { status: 404 }),
});
