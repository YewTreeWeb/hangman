import { RedisClient } from "bun";

import { memoryCallStorage } from "./api/friend";
import { zitadelVerifier } from "./api/playerToken";
import { redisCallStorage } from "./api/redisCallStorage";
import { redisScoreStorage } from "./api/redisScoreStorage";
import { memoryScoreStorage, scoresHandler } from "./api/scores";
import { friendRoutes } from "./friendRoutes";

/**
 * Builds every API route from the environment, for the local server and the Vercel Function.
 *
 * @param clientIpHeader - The header the proxy in front sets to the client's IP.
 * @returns The Friend, scores and players routes, kept in Redis when REDIS_URL is set.
 */
export function apiRoutes(clientIpHeader?: string) {
  const redisUrl = Bun.env.REDIS_URL;
  const redis = redisUrl ? new RedisClient(redisUrl) : undefined;
  const issuer = Bun.env.BUN_PUBLIC_ZITADEL_ISSUER;
  const clientId = Bun.env.BUN_PUBLIC_ZITADEL_CLIENT_ID;

  const counters = redis ? redisCallStorage(redis) : memoryCallStorage();

  return {
    ...friendRoutes(redis, clientIpHeader),
    ...scoresHandler({
      storage: redis ? redisScoreStorage(redis) : memoryScoreStorage(),
      hit: counters.hit,
      release: counters.release,
      verify:
        issuer && clientId
          ? zitadelVerifier(issuer, clientId)
          : async () => undefined,
      clientIpHeader,
    }),
  };
}
