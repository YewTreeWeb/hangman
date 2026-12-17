// Every API route, built from the environment. Shared by the local server
// (index.ts) and the Vercel Function (api/server.ts).
import { RedisClient } from "bun";

import { memoryCallStore } from "./api/friend";
import { zitadelVerifier } from "./api/playerToken";
import { redisCallStore } from "./api/redisCallStore";
import { redisScoreStore } from "./api/redisScoreStore";
import { memoryScoreStore, scoresHandler } from "./api/scores";
import { friendRoutes } from "./friendRoutes";

// clientIpHeader: the header the proxy in front sets to the client's IP
export function apiRoutes(clientIpHeader?: string) {
  // One client for Calls and scores: Upstash in production (a rediss:// URL);
  // unset keeps both in memory for dev
  const redisUrl = Bun.env.REDIS_URL;
  const redis = redisUrl ? new RedisClient(redisUrl) : undefined;
  // The same Zitadel the browser signs in with
  const issuer = Bun.env.BUN_PUBLIC_ZITADEL_ISSUER;
  // Tokens must be meant for this game's Zitadel app
  const clientId = Bun.env.BUN_PUBLIC_ZITADEL_CLIENT_ID;

  return {
    ...friendRoutes(redis, clientIpHeader),
    ...scoresHandler({
      store: redis ? redisScoreStore(redis) : memoryScoreStore(),
      // The Call store's per-IP counter, under its own names: keys
      hit: (redis ? redisCallStore(redis) : memoryCallStore()).hit,
      // Unset (no Zitadel in dev) treats every player as a guest
      verify:
        issuer && clientId
          ? zitadelVerifier(issuer, clientId)
          : async () => undefined,
      clientIpHeader,
    }),
  };
}
