import "../src/useFrozenEnv";
import "varlock/auto-load";
import "../src/instrument";

import { friendRoutes } from "../src/friendRoutes";

Bun.serve({
  routes: friendRoutes("x-vercel-forwarded-for"),
  fetch: () => new Response("Not found", { status: 404 }),
});
