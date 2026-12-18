import { faTrophy } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import {
  type LeaderboardEntry,
  SCORES_PATH,
  type ScoresReply,
} from "@/lib/scoresApi";

type Board =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; scores: LeaderboardEntry[] };

const fetchScores = async () => {
  const res = await fetch(SCORES_PATH, { signal: AbortSignal.timeout(10_000) });

  if (!res.ok) throw new Error(`GET ${SCORES_PATH} answered ${res.status}`);

  // SAFETY: the scores API answers 200 with a ScoresReply
  return ((await res.json()) as ScoresReply).scores;
};

function Scores({ board }: { board: Board }) {
  if (board.status === "loading") return <Spinner className="mx-auto" />;

  if (board.status === "error")
    return <p>The Leaderboard couldn't load. Try again later.</p>;

  if (board.scores.length === 0) return <p>No scores yet.</p>;

  return (
    <ol className="flex flex-col gap-2">
      {board.scores.map(({ name, score }, i) => (
        <li className="flex items-center gap-3" key={name}>
          <span className="w-6 font-bold">{i + 1}</span>
          <span className="flex-1 truncate">{name}</span>
          <span className="font-mono">{score}</span>
        </li>
      ))}
    </ol>
  );
}

// The ten highest Best Scores, fetched afresh each time it opens
export function Leaderboard() {
  const [board, setBoard] = useState<Board>({ status: "loading" });

  const load = (open: boolean) => {
    if (!open) return;

    setBoard({ status: "loading" });
    fetchScores()
      .then((scores) => setBoard({ status: "ready", scores }))
      .catch(() => setBoard({ status: "error" }));
  };

  return (
    <Dialog onOpenChange={load}>
      <DialogTrigger asChild>
        <Button
          className="w-full border-2 uppercase"
          variant="outline"
          size="lg"
        >
          <FontAwesomeIcon icon={faTrophy} />
          Leaderboard
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Leaderboard</DialogTitle>
          <DialogDescription>The ten highest Best Scores.</DialogDescription>
        </DialogHeader>
        <Scores board={board} />
      </DialogContent>
    </Dialog>
  );
}
