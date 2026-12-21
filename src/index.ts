import "varlock/auto-load";

import { serve } from "bun";

import { trustProxyFrom } from "./api/friend";
import { friendRoutes } from "./friendRoutes";
import index from "./index.html";

const server = serve({
  routes: {
    "/*": index,

    ...friendRoutes(
      trustProxyFrom(Bun.env.TRUST_PROXY) ? "cf-connecting-ip" : undefined,
    ),
  },

  development: process.env.NODE_ENV !== "production" && {
    hmr: true,

    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
