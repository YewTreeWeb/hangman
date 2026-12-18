// First import: patches console and Response for redaction and leak detection.
// Under `varlock run` it reuses the injected env rather than resolving again.
import "varlock/auto-load";

import { serve } from "bun";

import { trustProxyFrom } from "./api/friend";
import { apiRoutes } from "./apiRoutes";
import index from "./index.html";

const server = serve({
  routes: {
    // Serve index.html for all unmatched routes.
    "/*": index,

    // Behind Cloudflare (TRUST_PROXY) the client IP is in cf-connecting-ip
    ...apiRoutes(
      trustProxyFrom(Bun.env.TRUST_PROXY) ? "cf-connecting-ip" : undefined,
    ),
  },

  development: process.env.NODE_ENV !== "production" && {
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
