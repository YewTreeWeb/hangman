import { AccountBadge } from "@/components/accountBadge";
import { DifficultyLevel } from "@/components/difficultyLevel";
import { Leaderboard } from "@/components/leaderboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import "@/index.css";
import { faGamepad } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";

import { PlayerNameField } from "@/components/playerNameField";
import { usePlayerToken } from "@/hooks/usePlayerToken";
import { type ClaimRequest, PLAYERS_PATH } from "@/lib/scoresApi";
import { cn, levelOptions, newRound, resetGame } from "@/lib/utils";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type { LevelKey } from "@/types/game-types";

// Claims name for the signed-in player: "taken" when another account owns
// it, "failed" for any other failure, as a score could never be saved
// under a name the account doesn't hold
const claimName = async (name: string, token: string) => {
  const res = await fetch(PLAYERS_PATH, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name } satisfies ClaimRequest),
  }).catch(() => undefined);

  if (res?.ok) return "claimed";

  return res?.status === 409 ? "taken" : "failed";
};

export function HomePage() {
  const { setCategory, setPage, difficulty, category, setRound } =
    useGameStore();

  // Only a name that keeps the naming rule is ever stored
  const { name, setClaimedName } = useUserStore();
  const playerToken = usePlayerToken();
  // The name Play last failed to claim, so the field shows it as taken
  const [takenName, setTakenName] = useState<string>();
  // The name Play last failed to claim for another reason, shown as an error
  const [failedName, setFailedName] = useState<string>();

  // A signed-in player's name is claimed first, so a score save can never
  // clash with another account's name; the game only starts once it is held
  const startGame = async () => {
    if (!difficulty) return;

    // No token (a guest, or one that couldn't be renewed) plays as a guest
    const token = await playerToken();

    if (token) {
      const claim = await claimName(name, token);

      if (claim === "taken") return setTakenName(name);

      if (claim === "failed") return setFailedName(name);

      setClaimedName(name);
    }

    setRound(newRound(category, difficulty));
    resetGame();
    setPage("game");
  };

  // SAFETY: levelOptions is a Record<LevelKey, ...> literal, so its keys are exactly the LevelKey values
  const levels = Object.keys(levelOptions) as LevelKey[];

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
    <div className="container mx-auto flex flex-col items-center justify-center gap-8 px-20 py-5">
      {/* In the page flow, so it sits above the title and never overlaps it */}
      <div className="flex w-full justify-end">
        <AccountBadge />
      </div>
      <div className="mb-8 flex flex-1 flex-col items-center justify-center gap-4">
        <FontAwesomeIcon icon={faGamepad} size="5x" />
        <h1 className="text-4xl font-bold">Hangman Game</h1>
      </div>
      <PlayerNameField takenName={takenName} failedName={failedName} />
      <Card className="w-full gap-3 border-none bg-transparent p-0 shadow-none">
        <CardHeader>
          <CardTitle className="text-xs uppercase">Difficulty Levels</CardTitle>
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
              className={cn(
                "rounded-full text-xs shadow-none",
                cat === category
                  ? "border-2 border-lime-600 bg-lime-600/30 hover:bg-lime-600/50"
                  : "border-2 bg-transparent",
              )}
              variant="outline"
              size="sm"
              key={cat}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </Button>
          ))}
        </CardContent>
      </Card>
      <Button
        className={cn(
          "w-full border-2 border-lime-600 bg-lime-600 uppercase hover:bg-lime-700 disabled:border-lime-700/40 disabled:bg-lime-600/40 disabled:text-black/80",
          (!difficulty || !name) && "hover:cursor-not-allowed",
        )}
        size="lg"
        disabled={!difficulty || !name}
        onClick={() => void startGame()}
      >
        Play
      </Button>
      <Leaderboard />
    </div>
  );
}
