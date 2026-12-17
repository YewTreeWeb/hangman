import { useCallback } from "react";
import { useAuth } from "react-oidc-context";

import { type SaveScoreRequest, SCORES_PATH } from "@/lib/scoresApi";
import { useUserStore } from "@/store/gameStore";

/**
 * Saves a signed-in player's score as their game ends, so the server can
 * keep it as their Best Score. Does nothing for a guest.
 */
export const useSaveScore = () => {
  const token = useAuth().user?.access_token;

  return useCallback(() => {
    if (!token) return;

    // keepalive lets the save finish as the player leaves the game. A failed
    // save only costs this game's chance at a Best Score, so it is dropped
    // rather than holding the player up.
    void fetch(SCORES_PATH, {
      method: "POST",
      keepalive: true,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        score: useUserStore.getState().score,
      } satisfies SaveScoreRequest),
    }).catch(() => undefined);
  }, [token]);
};
