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
  release: CallStorage["release"];
  verify: VerifyToken;
  clientIpHeader?: string;
};

export const NAME_CHECKS_PER_IP = 60;

const NAME_CHECK_WINDOW_MS = 60_000;

export const CLAIMS_PER_ACCOUNT = 10;

const CLAIM_WINDOW_MS = 60_000;

export const SAVES_PER_ACCOUNT = 10;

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
        .flatMap(([sub, { score }]) => {
          const name = names.get(sub);

          return name ? [{ name, score }] : [];
        })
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

const NAME_CHECK_LIMIT = {
  key: "names",
  windowMs: NAME_CHECK_WINDOW_MS,
  max: NAME_CHECKS_PER_IP,
};

const CLAIM_LIMIT = {
  key: "claims",
  windowMs: CLAIM_WINDOW_MS,
  max: CLAIMS_PER_ACCOUNT,
};

export const BAD_TOKENS_PER_IP = 20;

const BAD_TOKEN_LIMIT = {
  key: "bad-tokens",
  windowMs: 60_000,
  max: BAD_TOKENS_PER_IP,
};

const SAVE_LIMIT = {
  key: "saves",
  windowMs: SAVE_WINDOW_MS,
  max: SAVES_PER_ACCOUNT,
};

const rateLimitedReply = () =>
  Response.json({ error: "rate-limited" }, { status: 429 });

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
 * @param deps.release - Takes back a hit, so a valid token never counts towards its IP's forged-token limit.
 * @param deps.verify - Checks a signed-in player's access token.
 * @param deps.clientIpHeader - The trusted proxy's client IP header.
 * @returns The /api/scores and /api/players route table.
 */
export const scoresHandler = ({
  storage,
  hit,
  release,
  verify,
  clientIpHeader,
}: ScoresDeps) => {
  const isOverLimit = async ({ key, windowMs, max }: Limit, id: string) =>
    (await hit(`${key}:${id}`, windowMs)) > max;

  const signedInSub = async (
    req: Request,
    server: ClientAddress | undefined,
    limit: Limit,
  ): Promise<string | Response> => {
    const ip = clientIp(req, server, clientIpHeader);

    if (await isOverLimit(BAD_TOKEN_LIMIT, ip)) return rateLimitedReply();

    const token = bearerToken(req);
    const sub = token && (await verify(token));

    if (!sub) return Response.json({ error: "invalid-token" }, { status: 401 });

    await release(`${BAD_TOKEN_LIMIT.key}:${ip}`);

    return (await isOverLimit(limit, sub)) ? rateLimitedReply() : sub;
  };

  return {
    [SCORES_PATH]: {
      GET: async () =>
        Response.json({
          scores: await storage.top(LEADERBOARD_SIZE),
        } satisfies ScoresReply),
      POST: async (req: Request, server?: ClientAddress) => {
        const sub = await signedInSub(req, server, SAVE_LIMIT);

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
        const sub = await signedInSub(req, server, CLAIM_LIMIT);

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

        if (
          await isOverLimit(
            NAME_CHECK_LIMIT,
            clientIp(req, server, clientIpHeader),
          )
        )
          return rateLimitedReply();

        return Response.json({
          status: await nameStatus(
            await storage.nameOwner(name),
            bearerToken(req),
            verify,
          ),
        } satisfies NameCheckReply);
      },
    },
  };
};
