import { useEffect, useEffectEvent } from "react";

import { roundStatus } from "@/lib/guess";
import { settleLoss, settleWin } from "@/lib/utils";
import { useGameStore } from "@/store/gameStore";
import type { LevelKey, Shields } from "@/types/game-types";

/**
 * Tells typing apart from guesses, so keys pressed in a text box or editable content are not guesses.
 *
 * @param target - Where the key was pressed.
 * @returns True for an input, textarea, select or editable content.
 */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

/**
 * Handles guessing for the current round: on-screen and physical keyboard
 * input, and the score, streak, lives and round count when a round ends.
 *
 * @param difficulty - The level, which sets how many wrong guesses lose.
 * @param zapped - Letters a Zap removed, which can't be guessed.
 * @param shields - The shields up, which decide what a lost round costs.
 * @returns guessedLetter, which guesses one letter, and timeUp, which loses the round when the timer runs out.
 */
export function useGuess(
  difficulty: LevelKey,
  zapped: string[],
  shields: Shields,
) {
  const { round, setRound, match, setMatch } = useGameStore();

  const { word, guessedLetters, status } = round;

  const endRound = (outcome: "won" | "lost") => {
    setMatch({ roundNumber: match.roundNumber + 1 });

    if (outcome === "won") settleWin();
    else settleLoss(shields);
  };

  const canGuess = (letter: string) =>
    status === "in-progress" &&
    !guessedLetters.includes(letter) &&
    !zapped.includes(letter);

  const guessedLetter = (letter: string) => {
    if (!canGuess(letter)) return;

    const next = [...guessedLetters, letter];
    const outcome = roundStatus(word, next, difficulty);

    setRound({ guessedLetters: next, status: outcome });

    if (outcome !== "in-progress") endRound(outcome);
  };

  const timeUp = () => {
    if (status !== "in-progress") return;

    setRound({ status: "lost" });
    endRound("lost");
  };

  const onKeyPress = useEffectEvent((e: KeyboardEvent) => {
    if (!/^[a-z]$/.test(e.key) || isTyping(e.target)) return;

    e.preventDefault();
    guessedLetter(e.key);
  });

  useEffect(() => {
    document.addEventListener("keypress", onKeyPress);

    return () => document.removeEventListener("keypress", onKeyPress);
  }, []);

  return { guessedLetter, timeUp };
}
