import { faHeart } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

import { Powers } from "@/components/powers";
import { Button } from "@/components/ui/button";
import { kbdKeys, type RoundStatus } from "@/lib/guess";
import { cn } from "@/lib/utils";
import type { PowerTypes } from "@/types/game-types";

export type ShieldKind = "none" | "shield" | "super";

const livesColour = {
  none: "text-red-700 dark:text-red-400",
  shield: "text-blue-700 dark:text-blue-400",
  super: "text-teal-700 dark:text-teal-400",
};

const heartColour = (extraLife: boolean, poisoned: boolean) => {
  if (extraLife)
    return "text-yellow-700! drop-shadow-[0_0_0.25rem_var(--color-yellow-300)] dark:text-yellow-300!";

  return poisoned ? "text-green-700! dark:text-green-600!" : "";
};

type StatsProps = {
  score: number;
  streak: number;
  lives: number;
  shield: ShieldKind;
  extraLife: boolean;
  poisoned: boolean;
  timeLeft?: number | null;
};

/**
 * The score, streak, timer and lives row. The hearts and streak take the
 * colour of an active shield, and the first heart glows for an extra life or
 * turns green when poisoned.
 *
 * @param props - The player's current standing.
 * @param props.score - Points this game.
 * @param props.streak - Rounds won in a row.
 * @param props.lives - Lives left, one heart each.
 * @param props.shield - The shield up, which colours the hearts.
 * @param props.extraLife - Whether the first heart is an extra life.
 * @param props.poisoned - Whether a failed potion has poisoned the first heart.
 * @param props.timeLeft - Seconds left, or null on a level without a timer.
 * @returns The stats row.
 */
export function Stats({
  score,
  streak,
  lives,
  shield,
  extraLife,
  poisoned,
  timeLeft = null,
}: StatsProps) {
  return (
    <div className="flex w-full flex-row items-center justify-between gap-2">
      <div className="flex items-center justify-start gap-6">
        <div className="flex flex-col gap-1 text-sm">
          <span>Score</span>
          <span className="text-lg font-bold">{score}</span>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <span>Streak</span>
          <span
            className={cn(
              "text-lg font-bold",
              shield === "super"
                ? "text-teal-700 dark:text-teal-400"
                : "text-foreground",
            )}
          >
            {streak}
          </span>
        </div>
        {timeLeft !== null && (
          <div className="flex flex-col gap-1 text-sm">
            <span>Time</span>
            <span
              role="timer"
              className={cn(
                "text-lg font-bold tabular-nums",
                timeLeft <= 10 && "text-red-700 dark:text-red-400",
              )}
            >
              {timeLeft}s
            </span>
          </div>
        )}
      </div>
      <div
        className="flex flex-col gap-1 text-sm"
        aria-label={`${lives} lives remaining`}
      >
        <span>Lives</span>
        <div className={cn("flex gap-x-2", livesColour[shield])}>
          {Array.from({ length: lives }, (_, i) => (
            <span key={i}>
              <FontAwesomeIcon
                icon={faHeart}
                size="lg"
                className={i === 0 ? heartColour(extraLife, poisoned) : ""}
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

type WordDisplayProps = {
  word: string;
  guessedLetters: string[];
  status: RoundStatus;
};

/**
 * The word as one slot per letter, showing guessed letters, and every letter
 * once the round ends, with the missed ones in red when it is lost.
 *
 * @param props - The round's word and guesses.
 * @param props.word - The word to guess.
 * @param props.guessedLetters - Letters guessed so far.
 * @param props.status - The round's status, which decides whether unguessed letters show.
 * @returns The letter slots, wrapping onto more lines for long words.
 */
export function WordDisplay({
  word,
  guessedLetters,
  status,
}: WordDisplayProps) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
      {[...word].map((char, i) => {
        const guessed = guessedLetters.includes(char);
        const missed = !guessed && status === "lost";

        return (
          <div key={i} className="w-6" data-testid="letter-slot">
            <span
              className={cn(
                "text-4xl font-bold uppercase",
                guessed || status !== "in-progress" ? "visible" : "invisible",
                missed ? "text-red-500" : "text-foreground",
              )}
            >
              {char}
            </span>
            <hr
              className={cn(
                "border-b",
                missed ? "border-red-500/70" : "border-foreground/70",
              )}
            />
          </div>
        );
      })}
    </div>
  );
}

type KeyboardProps = {
  guessedLetters: string[];
  zapped: string[];
  disabled: boolean;
  onGuess: (letter: string) => void;
};

/**
 * The on-screen QWERTY keyboard. Zapped letters disappear, and guessed ones
 * are disabled.
 *
 * @param props - The keyboard's state and handler.
 * @param props.guessedLetters - Letters already guessed, which can't be pressed again.
 * @param props.zapped - Letters a Zap power removed.
 * @param props.disabled - Whether every key is off, as between rounds.
 * @param props.onGuess - Called with the pressed letter.
 * @returns The keyboard rows.
 */
export function Keyboard({
  guessedLetters,
  zapped,
  disabled,
  onGuess,
}: KeyboardProps) {
  return (
    <section className="flex flex-col items-center justify-center gap-1">
      {kbdKeys.map((row) => (
        <div key={row} className="flex items-center justify-center gap-1">
          {[...row].map((char) => (
            <Button
              key={char}
              variant="outline"
              className={cn(
                "text-black uppercase",
                zapped.includes(char) && "hidden",
              )}
              onClick={() => onGuess(char)}
              disabled={
                disabled ||
                guessedLetters.includes(char) ||
                zapped.includes(char)
              }
            >
              {char}
            </Button>
          ))}
        </div>
      ))}
    </section>
  );
}

type PowerBarProps = {
  powers: PowerTypes[];
  specialPowers: PowerTypes[];
  wonPowers: Record<string, number>;
  hideClue: boolean;
  onUseSpecial: (power: PowerTypes) => void;
};

/**
 * The normal powers and the special powers the player holds from Feeling
 * Lucky, with a use count on any held more than once.
 *
 * @param props - The powers on offer.
 * @param props.powers - The level's normal powers.
 * @param props.specialPowers - Every special power the level offers; only held ones show.
 * @param props.wonPowers - How many of each special power the player holds, by name.
 * @param props.hideClue - Whether to hide Clue, as when the hint is always shown.
 * @param props.onUseSpecial - Called with the special power the player uses.
 * @returns The power bar, or null when there is no power to show.
 */
export function PowerBar({
  powers,
  specialPowers,
  wonPowers,
  hideClue,
  onUseSpecial,
}: PowerBarProps) {
  const ownedSpecialPowers = specialPowers.filter(
    (power) => (wonPowers[power.name] ?? 0) > 0,
  );

  if (powers.length === 0 && ownedSpecialPowers.length === 0) return null;

  return (
    <section>
      <div className="flex flex-col gap-4">
        <h5 className="text-left text-xs uppercase">Powers</h5>
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-5">
          {powers.map((power) => (
            <Powers
              key={power.name}
              {...power}
              className={hideClue && power.name === "Clue" ? "hidden" : ""}
            />
          ))}
          {ownedSpecialPowers.map((power) => (
            <Powers
              key={power.name}
              {...power}
              multiUse={(wonPowers[power.name] ?? 0) > 1}
              uses={wonPowers[power.name]}
              onUse={() => onUseSpecial(power)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
