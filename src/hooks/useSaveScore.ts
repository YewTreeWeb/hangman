import { useCallback } from "react";

import { type SaveScoreRequest, SCORES_PATH } from "@/lib/scoresApi";
import { useUserStore } from "@/store/gameStore";

import { usePlayerToken } from "./usePlayerToken";

/**
 * Saves a signed-in player's score as their game ends, so the server can
 * keep it as their Best Score. The save uses fetch keepalive so it finishes
 * as the player leaves, and a failed save is dropped rather than holding
 * them up.
 *
 * @returns A function that saves the current score; it does nothing for a
 * guest, or for a player whose expired token couldn't be renewed.
 */
export const useSaveScore = () => {
  const playerToken = usePlayerToken();

  return useCallback(() => {
    const { score } = useUserStore.getState();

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
