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

export type ScoreStorage = {
  top: (n: number) => Promise<LeaderboardEntry[]>;
  nameOwner: (name: string) => Promise<string | undefined>;
  claimName: (sub: string, name: string) => Promise<boolean>;
  saveScore: (sub: string, score: number) => Promise<boolean>;
};

type ScoresDeps = {
  storage: ScoreStorage;
  hit: CallStorage["hit"];
  verify: VerifyToken;
  clientIpHeader?: string;
};

export const NAME_CHECKS_PER_IP = 60;

const NAME_CHECK_WINDOW_MS = 60_000;

export const CLAIMS_PER_IP = 10;

const CLAIM_WINDOW_MS = 60_000;

export const SAVES_PER_IP = 10;

const SAVE_WINDOW_MS = 60_000;

/**
 * Keeps Best Scores in this process only, for dev without REDIS_URL, laid out like the Redis storage.
 *
 * @param players - Player Accounts to start with, by sub; one without a name is left off the Leaderboard.
 * @returns ScoreStorage backed by in-memory maps.
 */
export const memoryScoreStorage = (
  players: Record<string, LeaderboardEntry> = {},
): ScoreStorage => {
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

const bearerToken = (req: Request) =>
  req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];

const claimedName = async (req: Request) => {
  const name = (await readFields<keyof ClaimRequest>(req, ["name"]))?.name;

  return name && isPlayerName(name) ? name : undefined;
};

const savedScore = async (req: Request) => {
  const body: Partial<SaveScoreRequest> | null = await req
    .json()
    .catch(() => null);

  const score = body?.score;

  return score !== undefined && Number.isSafeInteger(score) && score >= 0
    ? score
    : undefined;
};

type Limit = { key: string; windowMs: number; max: number };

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

const nameStatus = async (
  owner: string | undefined,
  token: string | undefined,
  verify: VerifyToken,
): Promise<NameCheckReply["status"]> => {
  if (!owner) return "free";

  return token && (await verify(token)) === owner ? "yours" : "taken";
};

/**
 * Builds the scores and players API routes behind the Leaderboard and the Player Name field.
 *
 * @param deps - The storage, counter and verifier the routes use, so tests can pass fakes.
 * @param deps.storage - Where Best Scores and Player Names live.
 * @param deps.hit - The Call storage's fixed-window counter, shared so every limit lives in one place.
 * @param deps.verify - Checks a signed-in player's access token.
 * @param deps.clientIpHeader - The trusted proxy's client IP header.
 * @returns The /api/scores and /api/players route table.
 */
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

      if (!(await storage.saveScore(sub, score)))
        return Response.json({ error: "no-name" }, { status: 409 });

      return new Response(null, { status: 204 });
    },
  },
  [PLAYERS_PATH]: {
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
