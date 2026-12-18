import {
  type ClaimRequest,
  isPlayerName,
  LEADERBOARD_SIZE,
  type LeaderboardEntry,
  type NameCheckReply,
  PLAYERS_PATH,
  type SaveScoreRequest,
  SCORES_PATH,
  type ScoresReply,
} from "@/lib/scoresApi";

import {
  type CallStorage,
  type ClientAddress,
  clientIp,
  readFields,
} from "./friend";
import type { VerifyToken } from "./playerToken";

/**
 * The scores API behind the Leaderboard and the Player Name check. The storage
 * and rate-limit counter come in through ScoresDeps, so tests pass a memory
 * storage or a fake Redis.
 */

export type ScoreStorage = {
  // The n highest Best Scores with their Player Names, highest first
  top: (n: number) => Promise<LeaderboardEntry[]>;
  // The sub of the Player Account that owns name, in any letter case
  nameOwner: (name: string) => Promise<string | undefined>;
  // Claims name for the account sub. False when another account owns it.
  claimName: (sub: string, name: string) => Promise<boolean>;
  // Records score for the account sub, keeping its Best Score if higher.
  // False, recording nothing, when the account has no Player Name.
  saveScore: (sub: string, score: number) => Promise<boolean>;
};

type ScoresDeps = {
  storage: ScoreStorage;
  // The Call storage's fixed-window counter, shared so limits live in one place
  hit: CallStorage["hit"];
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

// One save per game that ends, so this only stops scripted saves
export const SAVES_PER_IP = 10;

const SAVE_WINDOW_MS = 60_000;

// Best Scores in this process only, for dev without REDIS_URL. Seeded with
// Player Accounts by sub, laid out like the Redis storage.
export const memoryScoreStorage = (
  players: Record<string, LeaderboardEntry> = {},
): ScoreStorage => {
  // Each account's Player Name by sub, as player:<sub> in Redis
  const names = new Map(
    Object.entries(players).map(([sub, { name }]) => [sub, name]),
  );

  const nameOwner = async (name: string) =>
    names
      .entries()
      .find(([, owned]) => owned.toLowerCase() === name.toLowerCase())?.[0];

  return {
    // Like the Redis storage, an account without a name is skipped
    top: async (n) =>
      Object.entries(players)
        .map(([sub, { name, score }]) => ({
          name: names.get(sub) ?? name,
          score,
        }))
        .filter(({ name }) => name)
        .sort((a, b) => b.score - a.score)
        .slice(0, n),
    nameOwner,
    claimName: async (sub, name) => {
      const owner = await nameOwner(name);

      if (owner && owner !== sub) return false;

      names.set(sub, name);

      return true;
    },
    saveScore: async (sub, score) => {
      const name = names.get(sub);

      if (!name) return false;

      if (score <= 0) return true;

      players[sub] = { name, score: Math.max(players[sub]?.score ?? 0, score) };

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

// The score from a save's JSON body, if it is a JSON number that is a
// non-negative integer. Read directly, since readFields would turn "1e3",
// "0x10" or [5] into strings that Number() accepts.
const savedScore = async (req: Request) => {
  // SAFETY: only score is read, and Number.isSafeInteger is false for
  // anything that isn't a number, so a body of another shape is rejected
  const body = (await req
    .json()
    .catch(() => null)) as Partial<SaveScoreRequest> | null;

  const score = body?.score;

  return score !== undefined && Number.isSafeInteger(score) && score >= 0
    ? score
    : undefined;
};

// A per-client rate limit: at most max requests per windowMs
type Limit = { key: string; windowMs: number; max: number };

// Checks the client's rate limit, then the access token: the signed-in
// player's sub, or the Response that refuses the request
const signedInSub = async (
  req: Request,
  server: ClientAddress | undefined,
  { hit, verify, clientIpHeader }: Omit<ScoresDeps, "storage">,
  { key, windowMs, max }: Limit,
): Promise<string | Response> => {
  const ip = clientIp(req, server, clientIpHeader);

  if ((await hit(`${key}:${ip}`, windowMs)) > max)
    return Response.json({ error: "rate-limited" }, { status: 429 });

  const token = bearerToken(req);
  const sub = token && (await verify(token));

  return sub || Response.json({ error: "invalid-token" }, { status: 401 });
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
  storage,
  hit,
  verify,
  clientIpHeader,
}: ScoresDeps) => ({
  [SCORES_PATH]: {
    GET: async () =>
      Response.json({
        scores: await storage.top(LEADERBOARD_SIZE),
      } satisfies ScoresReply),
    // Records the score of a signed-in player's game as it ends
    POST: async (req: Request, server?: ClientAddress) => {
      const sub = await signedInSub(
        req,
        server,
        { hit, verify, clientIpHeader },
        { key: "saves", windowMs: SAVE_WINDOW_MS, max: SAVES_PER_IP },
      );

      if (sub instanceof Response) return sub;

      const score = await savedScore(req);

      if (score === undefined)
        return Response.json({ error: "invalid-score" }, { status: 400 });

      // An unnamed account could never show on the Leaderboard
      if (!(await storage.saveScore(sub, score)))
        return Response.json({ error: "no-name" }, { status: 409 });

      return new Response(null, { status: 204 });
    },
  },
  [PLAYERS_PATH]: {
    // Claims a Player Name for the signed-in player; the first claim wins
    POST: async (req: Request, server?: ClientAddress) => {
      const sub = await signedInSub(
        req,
        server,
        { hit, verify, clientIpHeader },
        { key: "claims", windowMs: CLAIM_WINDOW_MS, max: CLAIMS_PER_IP },
      );

      if (sub instanceof Response) return sub;

      const name = await claimedName(req);

      if (!name)
        return Response.json({ error: "invalid-name" }, { status: 400 });

      if (!(await storage.claimName(sub, name)))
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
          await storage.nameOwner(name),
          bearerToken(req),
          verify,
        ),
      } satisfies NameCheckReply);
    },
  },
});
