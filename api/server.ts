import "../src/useFrozenEnv";
import "varlock/auto-load";
import "../src/instrument";

import { apiRoutes } from "../src/apiRoutes";

Bun.serve({
  routes: apiRoutes("x-vercel-forwarded-for"),
  fetch: () => new Response("Not found", { status: 404 }),
});
