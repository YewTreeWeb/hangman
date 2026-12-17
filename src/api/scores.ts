import {
  LEADERBOARD_SIZE,
  type LeaderboardEntry,
  SCORES_PATH,
  type ScoresReply,
} from "@/lib/scoresApi";

/**
 * The scores API behind the Leaderboard. The store comes in through
 * ScoresDeps, so tests pass a memory store or a fake Redis.
 */

export type ScoreStore = {
  // The n highest Best Scores with their Player Names, highest first
  top: (n: number) => Promise<LeaderboardEntry[]>;
};

type ScoresDeps = {
  store: ScoreStore;
};

// Best Scores in this process only, for dev without REDIS_URL. Seeded with
// Player Accounts by sub, laid out like the Redis store.
export const memoryScoreStore = (
  players: Record<string, LeaderboardEntry> = {},
): ScoreStore => ({
  top: async (n) =>
    Object.values(players)
      .sort((a, b) => b.score - a.score)
      .slice(0, n),
});

export const scoresHandler = ({ store }: ScoresDeps) => ({
  [SCORES_PATH]: {
    GET: async () =>
      Response.json({
        scores: await store.top(LEADERBOARD_SIZE),
      } satisfies ScoresReply),
  },
});
