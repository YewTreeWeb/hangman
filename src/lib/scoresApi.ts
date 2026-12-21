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

/**
 * Sends a JSON POST to the scores API as the signed-in player.
 *
 * @param path - The API path to post to.
 * @param token - The player's access token.
 * @param body - The request body, sent as JSON.
 * @param init - Extra fetch options, such as keepalive or a signal.
 * @returns The fetch response.
 */
export const postAsPlayer = (
  path: string,
  token: string,
  body: ClaimRequest | SaveScoreRequest,
  init?: RequestInit,
) =>
  fetch(path, {
    ...init,
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
