import { faTrophy } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRef, useState } from "react";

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

const SCORES_TIMEOUT_MS = 10_000;

type Board =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; scores: LeaderboardEntry[] };

const fetchScores = async (signal: AbortSignal) => {
  const res = await fetch(SCORES_PATH, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(SCORES_TIMEOUT_MS)]),
  });

  if (!res.ok) throw new Error(`GET ${SCORES_PATH} answered ${res.status}`);

  const reply: ScoresReply = await res.json();

  return reply.scores;
};

const scoresContent = (board: Board, retry: () => void) => {
  if (board.status === "loading")
    return <Spinner aria-label="Loading scores" className="mx-auto" />;

  if (board.status === "error")
    return (
      <div className="flex flex-col items-start gap-3">
        <p>The Leaderboard couldn't load.</p>
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </div>
    );

  if (board.scores.length === 0)
    return (
      <p>No scores yet. Sign in and finish a game to set the first one.</p>
    );

  return (
    <table className="w-full table-fixed">
      <thead className="text-muted-foreground text-left text-xs uppercase">
        <tr>
          <th scope="col" className="w-12 pb-2">
            Rank
          </th>
          <th scope="col" className="pb-2">
            Name
          </th>
          <th scope="col" className="w-20 pb-2 text-right">
            Score
          </th>
        </tr>
      </thead>
      <tbody>
        {board.scores.map(({ name, score }, i) => (
          <tr key={name}>
            <td className="py-1 font-bold">{i + 1}</td>
            <td className="truncate py-1">{name}</td>
            <td className="py-1 text-right font-mono">{score}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/**
 * The Leaderboard button and dialog, which loads the ten highest Best Scores
 * each time it opens.
 *
 * @returns The Leaderboard trigger button and its dialog.
 */
export function Leaderboard() {
  const [board, setBoard] = useState<Board>({ status: "loading" });
  const request = useRef<AbortController>(undefined);
  const region = useRef<HTMLDivElement>(null);

  const load = () => {
    request.current?.abort();

    const controller = new AbortController();

    request.current = controller;
    setBoard({ status: "loading" });
    fetchScores(controller.signal)
      .then((scores) => {
        if (!controller.signal.aborted) setBoard({ status: "ready", scores });
      })
      .catch(() => {
        if (!controller.signal.aborted) setBoard({ status: "error" });
      });
  };

  const retry = () => {
    region.current?.focus();
    load();
  };

  const changeOpen = (isOpen: boolean) => {
    if (isOpen) return load();

    request.current?.abort();
  };

  return (
    <Dialog onOpenChange={changeOpen}>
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
        <div
          ref={region}
          tabIndex={-1}
          aria-live="polite"
          aria-busy={board.status === "loading"}
          className="outline-none"
        >
          {scoresContent(board, retry)}
        </div>
      </DialogContent>
    </Dialog>
  );
}
