export const SCORES_PATH = "/api/scores";

export const LEADERBOARD_SIZE = 10;

export type LeaderboardEntry = { name: string; score: number };

export type ScoresReply = { scores: LeaderboardEntry[] };

export type SaveScoreRequest = { score: number };

export const PLAYERS_PATH = "/api/players";

export type NameCheckReply = { status: "free" | "taken" | "yours" };

export type ClaimRequest = { name: string };

/**
 * Checks the Player Name rule from GLOSSARY.md.
 *
 * @param name - The name to check.
 * @returns True for 3 to 16 letters, digits, _ or -.
 */
export const isPlayerName = (name: string) =>
  /^[A-Za-z0-9_-]{3,16}$/.test(name);
