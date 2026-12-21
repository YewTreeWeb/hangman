import { faLock } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";

import { Item, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useUserStore } from "@/store/gameStore";
import type { PowerTypes } from "@/types/game-types";

import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

/**
 * Shows a Power's button with its tooltip, uses badge and, while locked, its unlock badge.
 *
 * @param props - The Power to show.
 * @param props.name - The Power's name, recorded as active when used.
 * @param props.description - What the Power does, shown in the tooltip.
 * @param props.Icon - Renders the Power's icon.
 * @param props.active - Whether the Power can still be used.
 * @param props.multiUse - Whether the Power can be used more than once.
 * @param props.uses - The uses left, shown for a multi-use Power.
 * @param props.onUse - Called when the player uses the Power.
 * @param props.locked - Whether the Power must be bought before use.
 * @param props.toUnlock - The points it costs to unlock; 250 when unset.
 * @param props.className - Classes for the wrapper.
 * @returns The Power button.
 */
export function Powers(props: PowerTypes) {
  const {
    name,
    description,
    Icon,
    active,
    multiUse,
    uses,
    onUse,
    locked,
    toUnlock,
    className,
  } = props;

  const { activePowers, setActivePowers } = useUserStore();
  const [unlock, setUnlock] = useState(false);

  const stillLocked = locked && !unlock;

  const used =
    (activePowers.includes(name) && !multiUse) || stillLocked || !active;

  const ptsNeeded = toUnlock ?? 250;

  return (
    <div className={cn("relative w-fit", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="relative flex h-full w-fit flex-nowrap items-center justify-center rounded-full p-3 md:rounded-md"
            onClick={() => {
              setActivePowers([...activePowers, name]);
              onUse?.();
            }}
            disabled={used}
          >
            <Item className="flex w-full flex-nowrap items-center justify-center gap-2 p-0">
              <ItemMedia>{Icon()}</ItemMedia>
              <ItemContent className="flex flex-row flex-nowrap gap-1">
                <ItemTitle className="invisible md:visible">{name}</ItemTitle>
              </ItemContent>
            </Item>
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <span>{description}</span>
          {stillLocked && (
            <span className="text-xs italic">({ptsNeeded} pts to unlock)</span>
          )}
          {multiUse && <span>Uses before inactive: {uses}</span>}
        </TooltipContent>
      </Tooltip>
      {multiUse && (
        <Badge className="absolute -top-2 -right-2 h-5.5 w-5.5">{uses}</Badge>
      )}
      {stillLocked && (
        <UnlockBadge
          name={name}
          cost={ptsNeeded}
          onUnlock={() => setUnlock(true)}
        />
      )}
    </div>
  );
}

type UnlockBadgeProps = { name: string; cost: number; onUnlock: () => void };

function UnlockBadge({ name, cost, onUnlock }: UnlockBadgeProps) {
  const { score, setScore } = useUserStore();
  const affordable = score >= cost;

  return (
    <Badge
      className={cn(
        "absolute -top-2 -right-2 h-5.5 w-5.5",
        affordable && "hover:cursor-pointer",
      )}
      asChild={affordable}
    >
      {affordable ? (
        <button
          aria-label={`Unlock ${name}`}
          onClick={() => {
            onUnlock();
            setScore(score - cost);
          }}
        >
          <FontAwesomeIcon icon={faLock} size="sm" />
        </button>
      ) : (
        <FontAwesomeIcon icon={faLock} size="sm" />
      )}
    </Badge>
  );
}
