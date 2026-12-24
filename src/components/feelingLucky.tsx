import { CircleHelp, Frown } from "lucide-react";
import { type ComponentProps, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { dealCards, rollCost } from "@/lib/feelingLucky";
import { cn } from "@/lib/utils";
import { useUserStore } from "@/store/gameStore";
import type { LevelKey, PowerTypes } from "@/types/game-types";

type FeelingLuckyProps = {
  difficulty: LevelKey;
  specialPowers: PowerTypes[];
  rollBlocked: boolean;
  onWin: (name: string) => void;
};

type Deal = { cards: (string | null)[]; picked: number };

const orList = new Intl.ListFormat("en-GB", { type: "disjunction" });

/**
 * Lets the player spend points to pick one of three face-down Cards for a
 * chance at a Special Power. Once picked, every Card turns over.
 *
 * @param props - The pick's props.
 * @param props.difficulty - The level, which sets the cost and the odds.
 * @param props.specialPowers - The special Powers a Card can hold.
 * @param props.rollBlocked - Whether the player must use their special Power before picking again.
 * @param props.onWin - Called with the name of the Power won.
 * @returns The Feeling Lucky button and its dialog.
 */
export function FeelingLucky({
  difficulty,
  specialPowers,
  rollBlocked,
  onWin,
}: FeelingLuckyProps) {
  const { score, setScore } = useUserStore();
  const [open, setOpen] = useState(false);
  const [deal, setDeal] = useState<Deal>();

  const cost = rollCost(difficulty);
  const won = deal ? deal.cards[deal.picked] : undefined;
  const text = dialogText(deal, won, specialPowers, difficulty);

  const pick = (index: number) => {
    const cards = dealCards(specialPowers, difficulty);
    const name = cards[index];

    setScore(score - cost);

    if (name) onWin(name);

    setDeal({ cards, picked: index });
  };

  const openDialog = () => {
    setDeal(undefined);
    setOpen(true);
  };

  const close = () => setOpen(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? openDialog() : close())}
    >
      <DialogTrigger
        disabled={score < cost}
        className="focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md px-6 text-sm font-medium whitespace-nowrap transition-all outline-none hover:cursor-pointer focus-visible:ring-3 disabled:opacity-50 disabled:hover:cursor-not-allowed!"
      >
        Feeling Lucky <Badge>{cost} pts</Badge>
      </DialogTrigger>
      <DialogContent className="bg-card gap-6 rounded-3xl p-8 sm:max-w-xl">
        <DialogHeader className="gap-3">
          <p className="text-primary text-xs font-medium tracking-widest uppercase">
            Feeling Lucky
          </p>
          <DialogTitle className="text-2xl font-semibold" aria-live="polite">
            {text.title}
          </DialogTitle>
          <DialogDescription className="text-base">
            {text.description}
          </DialogDescription>
          {!deal && (
            <p className="text-muted-foreground text-sm">
              Costs {cost} pts. You have {score} to spend.
            </p>
          )}
          {!deal && rollBlocked && (
            <p className="text-destructive text-sm">
              Use your special power before picking again
            </p>
          )}
        </DialogHeader>
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {[0, 1, 2].map((index) => (
            <Card
              key={index}
              index={index}
              deal={deal}
              power={specialPowers.find((p) => p.name === deal?.cards[index])}
              disabled={rollBlocked}
              onPick={() => pick(index)}
            />
          ))}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            className="border-primary/60 text-primary hover:text-primary"
            onClick={close}
          >
            {deal ? "Back to the game" : "Not now"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function dialogText(
  deal: Deal | undefined,
  won: string | null | undefined,
  specialPowers: PowerTypes[],
  difficulty: LevelKey,
) {
  const powerNames = orList.format(specialPowers.map((p) => p.name));

  if (!deal) {
    return {
      title: "Pick a card",
      description:
        difficulty === "executioner"
          ? `Every card holds ${powerNames}.`
          : `Each card could hold ${powerNames}, or nothing at all.`,
    };
  }

  if (!won)
    return { title: "No luck this time", description: "Nothing this time." };

  return {
    title: `You won ${won}`,
    description: specialPowers.find((p) => p.name === won)?.description,
  };
}

type CardProps = {
  index: number;
  deal: Deal | undefined;
  power: PowerTypes | undefined;
  disabled: boolean;
  onPick: () => void;
};

const cardStyle = {
  faceDown:
    "border-primary/30 from-primary/25 to-card hover:border-primary/60 bg-linear-to-b enabled:hover:cursor-pointer disabled:opacity-50",
  picked: "border-primary bg-accent shadow-primary/25 shadow-lg",
  passed: "from-primary/10 to-card text-muted-foreground bg-linear-to-b",
};

function Card({ index, deal, power, disabled, onPick }: CardProps) {
  if (!deal) {
    return (
      <CardButton
        className={cardStyle.faceDown}
        disabled={disabled}
        aria-label={`Pick me, card ${index + 1}`}
        onClick={onPick}
      >
        <CircleHelp aria-hidden="true" className="text-primary size-8" />
        Pick me
      </CardButton>
    );
  }

  const picked = deal.picked === index;

  return (
    <CardButton
      className={picked ? cardStyle.picked : cardStyle.passed}
      aria-disabled
      aria-current={picked || undefined}
    >
      <span className={picked ? "text-primary" : "opacity-60"}>
        {power ? (
          <power.Icon />
        ) : (
          <Frown aria-hidden="true" className="size-8" />
        )}
      </span>
      {power?.name ?? "Empty"}
    </CardButton>
  );
}

function CardButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "focus-visible:ring-ring/50 flex aspect-3/4 flex-col items-center justify-center gap-3 rounded-2xl border p-2 text-center text-sm font-semibold transition outline-none focus-visible:ring-3",
        className,
      )}
      {...props}
    />
  );
}
