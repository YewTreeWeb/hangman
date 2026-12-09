import { serve } from "bun";

import { fishAsr } from "./api/fishAsr";
import {
  fishTts,
  friendHandler,
  kevClient,
  memoryCallStore,
  ollamaChat,
} from "./api/friend";
import words from "./data/words.json";
import index from "./index.html";

const friend = friendHandler({
  chat: ollamaChat(),
  tts: fishTts(),
  asr: fishAsr(),
  kev: kevClient(),
  thresholds: {
    rude: Number(Bun.env.KEV_RUDE_THRESHOLD) || 0.7,
    jailbreak: Number(Bun.env.KEV_JAILBREAK_THRESHOLD) || 0.7,
  },
  store: memoryCallStore(),
  now: Date.now,
  random: Math.random,
  words: Object.fromEntries(
    Object.entries(words).map(([category, list]) => [
      category,
      list.map((entry) => entry.word),
    ]),
  ),
});

const server = serve({
  routes: {
    // Serve index.html for all unmatched routes.
    "/*": index,

    "/api/friend/*": { POST: friend },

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
