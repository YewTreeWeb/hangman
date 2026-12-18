import { useCallback } from "react";

import { type SaveScoreRequest, SCORES_PATH } from "@/lib/scoresApi";
import { useUserStore } from "@/store/gameStore";

import { usePlayerToken } from "./usePlayerToken";

/**
 * Saves a signed-in player's score as their game ends, so the server can
 * keep it as their Best Score. Does nothing for a guest, or for a player
 * whose expired token couldn't be renewed.
 */
export const useSaveScore = () => {
  const playerToken = usePlayerToken();

  return useCallback(() => {
    // Read now: the game resets the score straight after asking for a save
    const { score } = useUserStore.getState();

    // keepalive lets the save finish as the player leaves the game. A failed
    // save only costs this game's chance at a Best Score, so it is dropped
    // rather than holding the player up.
    void playerToken().then((token) => {
      if (!token) return;

      return fetch(SCORES_PATH, {
        method: "POST",
        keepalive: true,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ score } satisfies SaveScoreRequest),
      }).catch(() => undefined);
    });
  }, [playerToken]);
};
