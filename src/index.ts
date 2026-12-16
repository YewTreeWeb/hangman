// First import: patches console and Response for redaction and leak detection.
// Under `varlock run` it reuses the injected env rather than resolving again.
import "varlock/auto-load";

import { serve } from "bun";

import { trustProxyFrom } from "./api/friend";
import { friendRoutes } from "./friendRoutes";
import index from "./index.html";

const server = serve({
  routes: {
    // Serve index.html for all unmatched routes.
    "/*": index,

    // Behind Cloudflare (TRUST_PROXY) the client IP is in cf-connecting-ip
    ...friendRoutes(
      trustProxyFrom(Bun.env.TRUST_PROXY) ? "cf-connecting-ip" : undefined,
    ),

    "/api/hello": {
      GET() {
        return Response.json({
          message: "Hello, world!",
          method: "GET",
        });
      },
      PUT() {
        return Response.json({
          message: "Hello, world!",
          method: "PUT",
        });
      },
    },

    "/api/hello/:name": (req) => {
      const name = req.params.name;

      return Response.json({
        message: `Hello, ${name}!`,
      });
    },
  },

  development: process.env.NODE_ENV !== "production" && {
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
