import {
  type ClaimRequest,
  isPlayerName,
  LEADERBOARD_SIZE,
  type LeaderboardEntry,
  type NameCheckReply,
  PLAYERS_PATH,
  SCORES_PATH,
  type ScoresReply,
} from "@/lib/scoresApi";

import {
  type CallStore,
  type ClientAddress,
  clientIp,
  readFields,
} from "./friend";
import type { VerifyToken } from "./playerToken";

/**
 * The scores API behind the Leaderboard and the Player Name check. The store
 * and rate-limit counter come in through ScoresDeps, so tests pass a memory
 * store or a fake Redis.
 */

export type ScoreStore = {
  // The n highest Best Scores with their Player Names, highest first
  top: (n: number) => Promise<LeaderboardEntry[]>;
  // The sub of the Player Account that owns name, in any letter case
  nameOwner: (name: string) => Promise<string | undefined>;
  // Claims name for the account sub. False when another account owns it.
  claimName: (sub: string, name: string) => Promise<boolean>;
};

type ScoresDeps = {
  store: ScoreStore;
  // The Call store's fixed-window counter, shared so limits live in one place
  hit: CallStore["hit"];
  // Checks a signed-in player's access token; a fake in tests
  verify: VerifyToken;
  // The header the proxy in front sets to the client's IP
  clientIpHeader?: string;
};

// Name checks are debounced, so a person typing stays well under this
export const NAME_CHECKS_PER_IP = 60;

const NAME_CHECK_WINDOW_MS = 60_000;

// One claim per press of Play, so this only stops scripted name grabbing
export const CLAIMS_PER_IP = 10;

const CLAIM_WINDOW_MS = 60_000;

// Best Scores in this process only, for dev without REDIS_URL. Seeded with
// Player Accounts by sub, laid out like the Redis store.
export const memoryScoreStore = (
  players: Record<string, LeaderboardEntry> = {},
): ScoreStore => {
  // Each account's Player Name by sub, as player:<sub> in Redis
  const names = new Map(
    Object.entries(players).map(([sub, { name }]) => [sub, name]),
  );

  const nameOwner = async (name: string) =>
    names
      .entries()
      .find(([, owned]) => owned.toLowerCase() === name.toLowerCase())?.[0];

  return {
    top: async (n) =>
      Object.entries(players)
        .map(([sub, { name, score }]) => ({
          name: names.get(sub) ?? name,
          score,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, n),
    nameOwner,
    claimName: async (sub, name) => {
      const owner = await nameOwner(name);

      if (owner && owner !== sub) return false;

      names.set(sub, name);

      return true;
    },
  };
};

// The token from "Authorization: Bearer <token>", if the request has one
const bearerToken = (req: Request) =>
  req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];

// The name from a claim's JSON body, if it has one that keeps the naming rule
const claimedName = async (req: Request) => {
  const name = (await readFields<keyof ClaimRequest>(req, ["name"]))?.name;

  return name && isPlayerName(name) ? name : undefined;
};

// "yours" only when a verified token's sub owns the name
const nameStatus = async (
  owner: string | undefined,
  token: string | undefined,
  verify: VerifyToken,
): Promise<NameCheckReply["status"]> => {
  if (!owner) return "free";

  return token && (await verify(token)) === owner ? "yours" : "taken";
};

export const scoresHandler = ({
  store,
  hit,
  verify,
  clientIpHeader,
}: ScoresDeps) => ({
  [SCORES_PATH]: {
    GET: async () =>
      Response.json({
        scores: await store.top(LEADERBOARD_SIZE),
      } satisfies ScoresReply),
  },
  [PLAYERS_PATH]: {
    // Claims a Player Name for the signed-in player; the first claim wins
    POST: async (req: Request, server?: ClientAddress) => {
      const ip = clientIp(req, server, clientIpHeader);

      if ((await hit(`claims:${ip}`, CLAIM_WINDOW_MS)) > CLAIMS_PER_IP)
        return Response.json({ error: "rate-limited" }, { status: 429 });

      const token = bearerToken(req);
      const sub = token && (await verify(token));

      if (!sub)
        return Response.json({ error: "invalid-token" }, { status: 401 });

      const name = await claimedName(req);

      if (!name)
        return Response.json({ error: "invalid-name" }, { status: 400 });

      if (!(await store.claimName(sub, name)))
        return Response.json({ error: "name-taken" }, { status: 409 });

      return Response.json({ name } satisfies ClaimRequest);
    },
  },
  [`${PLAYERS_PATH}/:name`]: {
    GET: async (
      req: Request & { params: { name: string } },
      server?: ClientAddress,
    ) => {
      const { name } = req.params;

      if (!isPlayerName(name))
        return Response.json({ error: "invalid-name" }, { status: 400 });

      const ip = clientIp(req, server, clientIpHeader);

      if ((await hit(`names:${ip}`, NAME_CHECK_WINDOW_MS)) > NAME_CHECKS_PER_IP)
        return Response.json({ error: "rate-limited" }, { status: 429 });

      return Response.json({
        status: await nameStatus(
          await store.nameOwner(name),
          bearerToken(req),
          verify,
        ),
      } satisfies NameCheckReply);
    },
  },
});
