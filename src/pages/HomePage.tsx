import { AccountBadge } from "@/components/accountBadge";
import { DifficultyLevel } from "@/components/difficultyLevel";
import { DisplayControls } from "@/components/displayControls";
import { Leaderboard } from "@/components/leaderboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import "@/index.css";
import { faGamepad } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { CheckIcon } from "lucide-react";
import { useRef, useState } from "react";

import { PlayerNameField } from "@/components/playerNameField";
import { Spinner } from "@/components/ui/spinner";
import { usePlayerToken } from "@/hooks/usePlayerToken";
import { type ClaimRequest, PLAYERS_PATH, postAsPlayer } from "@/lib/scoresApi";
import { cn, levelOptions, newRound, resetGame } from "@/lib/utils";
import { useGameStore, useUserStore } from "@/store/gameStore";
import { levels } from "@/types/game-types";

const CLAIM_TIMEOUT_MS = 10_000;

const claimName = async (name: string, token: string) => {
  const res = await postAsPlayer(
    PLAYERS_PATH,
    token,
    { name } satisfies ClaimRequest,
    { signal: AbortSignal.timeout(CLAIM_TIMEOUT_MS) },
  ).catch(() => undefined);

  if (res?.ok) return "claimed";

  return res?.status === 409 ? "taken" : "failed";
};

/**
 * The home page, where the player picks a name, difficulty and category,
 * then presses Play to claim the name and start a game.
 *
 * @returns The home page.
 */
export function HomePage() {
  const { setCategory, setPage, difficulty, category, setRound } =
    useGameStore();

  const { name, setClaimedName, setUnsaved } = useUserStore();
  const playerToken = usePlayerToken();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [takenName, setTakenName] = useState<string>();
  const [isStarting, setIsStarting] = useState(false);

  const startGame = async () => {
    if (!difficulty || !name || isStarting) return;

    setIsStarting(true);

    const token = await playerToken();
    const claim = token ? await claimName(name, token) : "guest";

    if (claim === "taken") {
      setIsStarting(false);
      setTakenName(name);
      nameInputRef.current?.focus();

      return;
    }

    if (claim === "claimed") setClaimedName(name);

    setUnsaved(claim === "failed");
    setRound(newRound(category, difficulty));
    resetGame();
    setPage("game");
  };

  const categories = [
    "Random",
    "Animals",
    "Food",
    "Science",
    "Geography",
    "Movies",
    "Music",
    "Sports",
    "Technology",
    "History",
    "Art",
    "Mythology",
    "Nature",
    "Structure",
    "Languages",
    "Weather",
    "Gems",
    "Tools",
    "Places",
    "Objects",
  ];

  return (
    <div className="container mx-auto flex flex-col items-center justify-center gap-8 px-4 py-5 sm:px-8 lg:px-20">
      <div className="flex w-full flex-wrap items-center justify-end gap-2">
        <DisplayControls />
        <AccountBadge />
      </div>
      <div className="mb-8 flex flex-1 flex-col items-center justify-center gap-4">
        <FontAwesomeIcon icon={faGamepad} size="5x" />
        <h1 className="text-4xl font-bold">Hangman Game</h1>
      </div>
      <form
        className="flex w-full flex-col items-center justify-center gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          void startGame();
        }}
      >
        <PlayerNameField ref={nameInputRef} takenName={takenName} />
        <Card className="w-full gap-3 border-none bg-transparent p-0 shadow-none">
          <CardHeader>
            <CardTitle className="text-xs uppercase">
              Difficulty Levels
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center gap-3 px-0">
            {levels.map((level) => (
              <DifficultyLevel
                active={level === difficulty}
                key={level}
                level={level}
                {...levelOptions[level]}
                timer={!!levelOptions[level].timer}
              />
            ))}
          </CardContent>
        </Card>
        <Card className="w-full gap-3 border-none bg-transparent p-0 shadow-none">
          <CardHeader>
            <CardTitle className="text-xs uppercase">Category</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-start gap-2">
            {categories.map((cat) => (
              <Button
                type="button"
                aria-pressed={cat === category}
                className={cn(
                  "rounded-full text-xs shadow-none",
                  cat === category
                    ? "border-2 border-lime-600 bg-lime-600/30 font-bold hover:bg-lime-600/50"
                    : "border-2 bg-transparent",
                )}
                variant="outline"
                size="sm"
                key={cat}
                onClick={() => setCategory(cat)}
              >
                {cat === category && <CheckIcon aria-hidden="true" />}
                {cat}
              </Button>
            ))}
          </CardContent>
        </Card>
        <Button
          type="submit"
          className="w-full border-2 border-lime-700 bg-lime-700 text-white uppercase hover:bg-lime-800 disabled:border-lime-700/40 disabled:bg-lime-600/40 disabled:text-black/80"
          size="lg"
          disabled={!difficulty || !name || isStarting}
          aria-busy={isStarting}
        >
          {isStarting && <Spinner aria-label="Starting game" />}
          Play
        </Button>
      </form>
      <Leaderboard />
    </div>
  );
}
