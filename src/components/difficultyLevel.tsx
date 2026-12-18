import { CheckIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { useGameStore } from "@/store/gameStore";
import type { LevelKey } from "@/types/game-types";

import { Button } from "./ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "./ui/item";

type DifficultyLevelProps = {
  level: LevelKey;
  tries: number;
  timer: boolean;
  powers: boolean | number;
  active: boolean;
};

const powersLabel = (powers: boolean | number) => {
  if (powers === true) return "All powers";

  return powers ? `${powers} powers` : "No powers";
};

/**
 * A difficulty level the player can pick, pressed while it is the chosen one.
 *
 * @param props - The level's props.
 * @param props.level - The difficulty level it picks.
 * @param props.tries - How many wrong guesses the level allows.
 * @param props.timer - Whether the level has a round timer.
 * @param props.powers - Which powers the level allows: all, a count, or none.
 * @param props.active - Whether this is the chosen level.
 * @returns A toggle button describing the level.
 */
export function DifficultyLevel({
  level,
  tries,
  timer,
  powers,
  active = false,
}: DifficultyLevelProps) {
  const { setDifficulty } = useGameStore();

  return (
    <Button
      type="button"
      aria-pressed={active}
      variant="outline"
      className={cn(
        "h-full w-full border-2 p-0 shadow-none",
        active
          ? "border-lime-600 bg-lime-600/30 hover:bg-lime-600/50"
          : "bg-transparent",
      )}
      onClick={() => setDifficulty(level)}
    >
      <ItemGroup className="w-full">
        <Item
          variant="outline"
          className="flex w-full items-center justify-start border-none"
        >
          <ItemActions className="flex-1">
            <ItemContent className="flex flex-row items-center justify-start gap-5">
              <ItemTitle className="font-bold capitalize">
                {active && <CheckIcon aria-hidden="true" />}
                {level}
              </ItemTitle>
              <ItemDescription asChild>
                <ul className="flex w-full items-center justify-start gap-2.5 text-xs *:flex *:items-center *:gap-2.5 *:after:size-1 *:after:rounded-full *:after:bg-black/70 *:last:after:hidden">
                  <li>{tries} tries</li>
                  <li>{timer ? "With timer" : "No timer"}</li>
                  <li>{powersLabel(powers)}</li>
                </ul>
              </ItemDescription>
            </ItemContent>
          </ItemActions>
        </Item>
      </ItemGroup>
    </Button>
  );
}
