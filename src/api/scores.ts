import {
  isPlayerName,
  LEADERBOARD_SIZE,
  type LeaderboardEntry,
  type NameCheckReply,
  PLAYERS_PATH,
  SCORES_PATH,
  type ScoresReply,
} from "@/lib/scoresApi";

import { type CallStore, type ClientAddress, clientIp } from "./friend";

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
};

type ScoresDeps = {
  store: ScoreStore;
  // The Call store's fixed-window counter, shared so limits live in one place
  hit: CallStore["hit"];
  // The header the proxy in front sets to the client's IP
  clientIpHeader?: string;
};

// Name checks are debounced, so a person typing stays well under this
export const NAME_CHECKS_PER_IP = 60;

const NAME_CHECK_WINDOW_MS = 60_000;

// Best Scores in this process only, for dev without REDIS_URL. Seeded with
// Player Accounts by sub, laid out like the Redis store.
export const memoryScoreStore = (
  players: Record<string, LeaderboardEntry> = {},
): ScoreStore => ({
  top: async (n) =>
    Object.values(players)
      .sort((a, b) => b.score - a.score)
      .slice(0, n),
  nameOwner: async (name) =>
    Object.entries(players).find(
      ([, player]) => player.name.toLowerCase() === name.toLowerCase(),
    )?.[0],
});

export const scoresHandler = ({ store, hit, clientIpHeader }: ScoresDeps) => ({
  [SCORES_PATH]: {
    GET: async () =>
      Response.json({
        scores: await store.top(LEADERBOARD_SIZE),
      } satisfies ScoresReply),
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
        status: (await store.nameOwner(name)) ? "taken" : "free",
      } satisfies NameCheckReply);
    },
  },
});
