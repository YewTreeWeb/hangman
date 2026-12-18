import { useCallback, useEffect, useRef } from "react";

import {
  postAsPlayer,
  type SaveScoreRequest,
  SCORES_PATH,
} from "@/lib/scoresApi";
import { useUserStore } from "@/store/gameStore";

import { usePlayerToken } from "./usePlayerToken";

/**
 * Saves a signed-in player's score as their game ends, so the server can
 * keep it as their Best Score. The save uses fetch keepalive so it finishes
 * as the player leaves, and a failed save is dropped rather than holding
 * them up.
 *
 * @returns A function that saves the current score and resolves once the
 * request has been sent, or skipped for a guest, an unsaved game, or a
 * player whose expired token couldn't be renewed.
 */
export const useSaveScore = () => {
  const playerToken = usePlayerToken();

  return useCallback(async () => {
    const { score, unsaved } = useUserStore.getState();

    if (unsaved) return;

    const token = await playerToken();

    if (!token) return;

    void postAsPlayer(
      SCORES_PATH,
      token,
      { score } satisfies SaveScoreRequest,
      { keepalive: true },
    ).catch(() => undefined);
  }, [playerToken]);
};

/**
 * Saves the score once when the game ends, whichever guess or power took the
 * last life. A token renewal on the Game Over screen doesn't save it again;
 * the next game can save once more.
 *
 * @param gameOver - Whether the game has ended with no lives left.
 */
export function useSaveOnGameOver(gameOver: boolean) {
  const saveScore = useSaveScore();
  const isSaved = useRef(false);

  useEffect(() => {
    if (!gameOver) {
      isSaved.current = false;

      return;
    }

    if (isSaved.current) return;

    isSaved.current = true;
    void saveScore();
  }, [gameOver, saveScore]);
}
