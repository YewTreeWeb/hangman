/**
 * What the scores API and the Leaderboard agree on. Both the server and the
 * browser bundle import this, so it must never import server-only code.
 */

export const SCORES_PATH = "/api/scores";

// How many Best Scores the Leaderboard shows
export const LEADERBOARD_SIZE = 10;

// One Leaderboard row: a Player Name and its Best Score
export type LeaderboardEntry = { name: string; score: number };

// 200 from GET SCORES_PATH, highest first
export type ScoresReply = { scores: LeaderboardEntry[] };

// GET PLAYERS_PATH/<name> says whether a Player Name is free
export const PLAYERS_PATH = "/api/players";

// 200 from GET PLAYERS_PATH/<name>. "yours": the name belongs to the
// signed-in player whose access token came with the check.
export type NameCheckReply = { status: "free" | "taken" | "yours" };

// The body of POST PLAYERS_PATH, which claims name for the signed-in player
// whose access token comes with it. 200 echoes it back; 401 without a valid
// token, 409 when another Player Account owns the name.
export type ClaimRequest = { name: string };

// The Player Name rule (GLOSSARY.md): 3–16 letters, digits, _ or -
export const isPlayerName = (name: string) =>
  /^[A-Za-z0-9_-]{3,16}$/.test(name);
