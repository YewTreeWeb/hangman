import { useEffect, useEffectEvent, useState } from "react";

import { useGameStore } from "@/store/gameStore";

/**
 * Shows the loading spinner 2s after a round ends and loads the next word at
 * 4s. Stops when the player has no lives left.
 *
 * @param roundOver - Whether the round has been won or lost.
 * @param lives - The player's lives; at 0 the game is over and nothing loads.
 * @param nextWord - Loads the next round.
 * @returns Whether the loading spinner shows.
 */
export function useAutoAdvance(
  roundOver: boolean,
  lives: number,
  nextWord: () => void,
) {
  const [loading, setLoading] = useState(false);

  const advance = useEffectEvent(() => {
    setLoading(false);
    nextWord();
  });

  useEffect(() => {
    if (!roundOver || lives === 0) return;

    const showLoading = setTimeout(() => setLoading(true), 2000);
    const loadNext = setTimeout(advance, 4000);

    return () => {
      clearTimeout(showLoading);
      clearTimeout(loadNext);
    };
  }, [roundOver, lives]);

  return loading;
}

// How long a brief notice, or the Friend's last line, stays on screen
export const AUTO_CLOSE_MS = 5000;

/**
 * Closes a brief notice AUTO_CLOSE_MS after it opens.
 *
 * @param open - Whether the notice is showing.
 * @param close - Closes it.
 */
export function useAutoClose(open: boolean, close: () => void) {
  const onTimeout = useEffectEvent(close);

  useEffect(() => {
    if (!open) return;

    const timer = setTimeout(onTimeout, AUTO_CLOSE_MS);

    return () => clearTimeout(timer);
  }, [open]);
}

/**
 * Counts the round's timeLeft down once a second while running. Stopping
 * keeps timeLeft, so it resumes.
 *
 * @param running - Whether the timer counts down.
 * @param onTimeUp - Called when timeLeft reaches 0.
 */
export function useRoundTimer(running: boolean, onTimeUp: () => void) {
  const timeUp = useEffectEvent(onTimeUp);

  useEffect(() => {
    if (!running) return;

    const tick = setInterval(() => {
      const { round, setRound } = useGameStore.getState();

      if (round.timeLeft === null) return;

      const timeLeft = round.timeLeft - 1;
      setRound({ timeLeft });

      if (timeLeft <= 0) timeUp();
    }, 1000);

    return () => clearInterval(tick);
  }, [running]);
}
