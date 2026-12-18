import { gallowsBuilt } from "@/lib/guess";
import type { LevelKey } from "@/types/game-types";

type DrawingProps = {
  difficulty: LevelKey | null;
  wrongGuesses: number;
};

/**
 * Draws the gallows and hangman one part per wrong guess. On levels where the
 * gallows start built, they show from the start and only the body grows.
 *
 * @param props - The drawing's state.
 * @param props.wrongGuesses - Wrong guesses so far, one part each.
 * @param props.difficulty - The level, which decides whether the gallows start built.
 * @returns The drawing, a fixed 16rem wide.
 */
export function HangmanDrawing({ wrongGuesses, difficulty }: DrawingProps) {
  const LEFT_LEG = (
    <span
      key="left-leg"
      data-id="left-leg"
      className="absolute top-52 right-5.5 h-18 w-1.5 rotate-38 self-end bg-black dark:bg-white"
    ></span>
  );

  const RIGHT_LEG = (
    <span
      key="right-leg"
      data-id="right-leg"
      className="absolute top-52 -right-5.5 h-18 w-1.5 -rotate-38 self-end bg-black dark:bg-white"
    ></span>
  );

  const LEFT_ARM = (
    <span
      key="left-arm"
      data-id="left-arm"
      className="absolute top-25 right-5 h-15 w-1.5 -rotate-38 self-end bg-black dark:bg-white"
    ></span>
  );

  const RIGHT_ARM = (
    <span
      key="right-arm"
      data-id="right-arm"
      className="absolute top-25 -right-5 h-15 w-1.5 rotate-38 self-end bg-black dark:bg-white"
    ></span>
  );

  const BODY = (
    <span
      key="body"
      data-id="body"
      className="absolute top-29 right-0 h-25 w-1.5 self-end bg-black dark:bg-white"
    ></span>
  );

  const HEAD = (
    <span
      key="head"
      data-id="head"
      className="absolute top-17.5 -right-5 h-12 w-12 self-end rounded-full border-6 border-black dark:border-white"
    ></span>
  );

  const ROPE = (
    <span
      key="rope"
      data-id="rope"
      className="absolute top-0 right-0 h-18 w-2 self-end bg-black dark:bg-white"
    ></span>
  );

  const SUPPORT_BEAM = (
    <span
      key="support-beam"
      data-id="support-beam"
      className="absolute top-10 right-26 h-2.5 w-30 -rotate-40 bg-black dark:bg-white"
    ></span>
  );

  const TOP_BEAM = (
    <span
      key="top-beam"
      data-id="top-beam"
      className="mr-2 inline-flex h-2.5 w-52 self-end bg-black dark:bg-white"
    ></span>
  );

  const POLE = (
    <span
      key="pole"
      data-id="pole"
      className="ml-10 h-96 w-2.5 bg-black dark:bg-white"
    ></span>
  );

  const BASE = (
    <span
      key="base"
      data-id="base"
      className="h-2.5 w-64 bg-black dark:bg-white"
    ></span>
  );

  const BODY_PARTS = [HEAD, BODY, LEFT_ARM, RIGHT_ARM, LEFT_LEG, RIGHT_LEG];
  const GALLOW_PARTS = [BASE, POLE, TOP_BEAM, SUPPORT_BEAM, ROPE];
  const PARTS = GALLOW_PARTS.concat(BODY_PARTS);

  const hardMode = gallowsBuilt(difficulty);

  return (
    <div className="relative h-101 w-64">
      <div className="flex h-full w-full flex-col-reverse items-start">
        {hardMode
          ? [...BODY_PARTS.slice(0, wrongGuesses), ...GALLOW_PARTS]
          : PARTS.slice(0, wrongGuesses)}
      </div>
    </div>
  );
}
