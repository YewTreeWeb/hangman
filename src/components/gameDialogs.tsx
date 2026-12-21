import {
  faBomb,
  faCircleXmark,
  faFaceGrinStars,
  faPhone,
  faPhoneSlash,
  faRepeat,
  faShield,
  faShieldHeart,
  faSkull,
  faSkullCrossbones,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useState } from "react";

import { MicButton } from "@/components/micButton";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { MAX_MESSAGE_CHARS } from "@/lib/friendApi";
import { cn, endGame } from "@/lib/utils";
import type { Call, CallLine } from "@/types/game-types";

function LoadingNextWord() {
  return (
    <>
      <Spinner />
      <span>... Loading next word</span>
    </>
  );
}

type RoundLostDialogProps = {
  open: boolean;
  word: string;
  dead: boolean;
  bombed?: boolean;
  shielded: boolean;
  loading: boolean;
};

const lostText = (dead: boolean, bombed: boolean, shielded: boolean) => {
  if (dead && bombed)
    return {
      saved: false,
      icon: faSkullCrossbones,
      title: "Game Over",
      message: "The bomb went off. Better luck next time.",
    };

  if (dead)
    return {
      saved: false,
      icon: faSkullCrossbones,
      title: "Hanged!",
      message: "You have died! Better luck next time.",
    };

  if (shielded)
    return {
      saved: true,
      icon: faShieldHeart,
      title: "Shield Activated",
      message: "You were saved!",
    };

  return { saved: false, icon: faSkull, title: "Hanged!", message: "" };
};

/**
 * Tells the player they lost the round, and whether a Shield saved them or the game is over.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @param props.word - The word the player missed.
 * @param props.dead - Whether the player has no lives left, which ends the game.
 * @param props.bombed - Whether the Bomb ended the game.
 * @param props.shielded - Whether a Shield saved the player's life.
 * @param props.loading - Whether the next word is loading.
 * @returns The round lost dialog.
 */
export function RoundLostDialog({
  open,
  word,
  dead,
  bombed = false,
  shielded,
  loading,
}: RoundLostDialogProps) {
  const text = lostText(dead, bombed, shielded);

  return (
    <Dialog open={open}>
      <DialogContent
        className="flex flex-col items-center justify-center gap-6 border-2 border-red-600 text-center"
        showCloseButton={false}
      >
        <DialogHeader
          className={cn(
            "flex flex-col items-center justify-center gap-4",
            text.saved
              ? "text-blue-700 dark:text-blue-500"
              : "text-red-700 dark:text-red-400",
          )}
        >
          <FontAwesomeIcon icon={text.icon} size="5x" />
          <DialogTitle className="uppercase">{text.title}</DialogTitle>
        </DialogHeader>
        <DialogDescription className="text-foreground">
          The word was:{" "}
          <span className="uppercase underline underline-offset-3">{word}</span>
        </DialogDescription>
        {text.message && <p className="text-sm">{text.message}</p>}
        <DialogFooter className="flex flex-row items-center justify-center text-center text-xs">
          {dead ? (
            <Button size="lg" className="uppercase" onClick={endGame}>
              Main Menu
            </Button>
          ) : (
            loading && <LoadingNextWord />
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type RoundWonDialogProps = { open: boolean; earned: number; loading: boolean };

/**
 * Tells the player they won the round and how many points they earned.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @param props.earned - The points the round earned.
 * @param props.loading - Whether the next word is loading.
 * @returns The round won dialog.
 */
export function RoundWonDialog({ open, earned, loading }: RoundWonDialogProps) {
  return (
    <Dialog open={open}>
      <DialogContent
        className="flex flex-col items-center justify-center gap-6 border-2 border-lime-600 text-center"
        showCloseButton={false}
      >
        <DialogHeader className="flex flex-col items-center justify-center gap-4 text-lime-700 dark:text-lime-600">
          <FontAwesomeIcon icon={faFaceGrinStars} size="5x" />
          <DialogTitle className="uppercase">You won!</DialogTitle>
        </DialogHeader>
        <DialogDescription>You earned {earned} points.</DialogDescription>
        {loading && (
          <DialogFooter className="flex flex-row items-center justify-center text-center text-xs">
            <LoadingNextWord />
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

const ordinal = (n: number) => {
  const suffix: Record<Intl.LDMLPluralRule, string> = {
    zero: "th",
    one: "st",
    two: "nd",
    few: "rd",
    many: "th",
    other: "th",
  };

  return `${n}${suffix[new Intl.PluralRules("en", { type: "ordinal" }).select(n)]}`;
};

type RevealDialogProps = {
  open: boolean;
  word: string;
  guessedLetters: string[];
  onReveal: (letter: string) => void;
  onCancel: () => void;
};

/**
 * Lets the player pick a hidden position for Reveal to uncover.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @param props.word - The round's word.
 * @param props.guessedLetters - The letters already guessed, whose positions are not hidden.
 * @param props.onReveal - Called with the letter at the chosen position.
 * @param props.onCancel - Called when the player cancels the Power.
 * @returns The reveal dialog.
 */
export function RevealDialog({
  open,
  word,
  guessedLetters,
  onReveal,
  onCancel,
}: RevealDialogProps) {
  const hidden = [...word].flatMap((char, i) =>
    guessedLetters.includes(char) ? [] : [{ char, position: i + 1 }],
  );

  return (
    <Dialog open={open}>
      <DialogContent
        className="flex flex-col items-center justify-center gap-6 border-2 border-purple-600 text-center"
        showCloseButton={false}
      >
        <DialogHeader className="flex flex-col items-center justify-center gap-4 text-purple-600 dark:text-purple-400">
          <DialogTitle className="uppercase">Reveal a letter</DialogTitle>
          <DialogDescription>
            Choose a position — that letter will be uncovered.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-2">
          {hidden.map(({ position }) => (
            <div key={position} className="w-6">
              <hr className="border-foreground border-b" />
            </div>
          ))}
          <p className="uppercase">hidden positions</p>
          {hidden.map(({ char, position }) => (
            <Button
              key={position}
              className="w-6"
              variant="outline"
              onClick={() => onReveal(char)}
            >
              {ordinal(position)}
            </Button>
          ))}
          <Button variant="outline" onClick={onCancel}>
            Cancel Power
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Tells the player their Shield is active.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @returns The shield dialog.
 */
export function ShieldDialog({ open }: { open: boolean }) {
  return (
    <Dialog open={open}>
      <DialogContent
        className="flex flex-col items-center justify-center gap-6 border-2 border-blue-400 text-center"
        showCloseButton={false}
      >
        <DialogHeader className="flex flex-col items-center justify-center gap-4 text-blue-700 dark:text-blue-400">
          <FontAwesomeIcon icon={faShield} size="5x" />
          <DialogTitle className="uppercase">Shield Activated</DialogTitle>
        </DialogHeader>
        <DialogDescription>
          You have activated your shield. Protection awaits you.
        </DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

type NoAnswerDialogProps = { open: boolean; onClose: () => void };

/**
 * Tells the player the Friend didn't pick up and Phone a Friend is still theirs.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @param props.onClose - Called when the player dismisses it.
 * @returns The No Answer dialog.
 */
export function NoAnswerDialog({ open, onClose }: NoAnswerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(stillOpen) => stillOpen || onClose()}>
      <DialogContent
        className="flex flex-col items-center justify-center gap-6 border-2 border-sky-500 text-center"
        showCloseButton={false}
      >
        <DialogHeader className="flex flex-col items-center justify-center gap-4 text-sky-700 dark:text-sky-500">
          <FontAwesomeIcon icon={faPhoneSlash} size="5x" />
          <DialogTitle className="uppercase">No Answer</DialogTitle>
        </DialogHeader>
        <DialogDescription>
          Your Friend didn't pick up. Phone a Friend is still yours to use.
        </DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

type RevivalDialogProps = {
  open: boolean;
  usedPowers: string[];
  onRestore: (power: string) => void;
};

/**
 * Lets the player choose a used Power to restore, then confirm it.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @param props.usedPowers - The Powers the player can restore.
 * @param props.onRestore - Called with the confirmed Power.
 * @returns The revival dialog.
 */
export function RevivalDialog({
  open,
  usedPowers,
  onRestore,
}: RevivalDialogProps) {
  const [restorePower, setRestorePower] = useState("");

  return (
    <Dialog open={open}>
      <DialogContent
        className="flex flex-col items-center justify-center gap-6 border-2 border-indigo-400 text-center"
        showCloseButton={false}
      >
        <DialogHeader className="flex flex-col items-center justify-center gap-4 text-indigo-700 dark:text-indigo-400">
          <FontAwesomeIcon icon={faRepeat} size="5x" />
          <DialogTitle className="uppercase">Restore a used power</DialogTitle>
          <DialogDescription className="text-center text-sm">
            You can only restore normal powers and not special ones you win
          </DialogDescription>
        </DialogHeader>
        <div>
          <div className="flex items-center justify-center gap-4">
            {usedPowers.map((power) => (
              <Button
                key={power}
                variant="outline"
                size="sm"
                onClick={() => setRestorePower(power)}
                activeBtn={restorePower === power}
                className="uppercase"
              >
                {power}
              </Button>
            ))}
          </div>
          <div className="mt-6 flex flex-col items-center justify-center gap-4">
            {restorePower && (
              <>
                <p className="text-xs">
                  Are you sure you want to restore the power{" "}
                  <span className="font-bold uppercase">{restorePower}</span>?
                </p>
                <div className="flex items-center justify-center gap-4">
                  <Button
                    variant="secondary"
                    onClick={() => setRestorePower("")}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      onRestore(restorePower);
                      setRestorePower("");
                    }}
                  >
                    Confirm
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type FailedPowerDialogProps = {
  open: boolean;
  poisoned: boolean;
  onClose: () => void;
};

/**
 * Tells the player their Power failed, or that it poisoned them and costs a life.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @param props.poisoned - Whether the Power poisoned the player rather than just failing.
 * @param props.onClose - Called when the player closes it.
 * @returns The failed power dialog.
 */
export function FailedPowerDialog({
  open,
  poisoned,
  onClose,
}: FailedPowerDialogProps) {
  return (
    <Dialog open={open}>
      <DialogContent
        className={cn(
          "flex flex-col items-center justify-center gap-6 border-2 text-center",
          poisoned
            ? "border-green-700 dark:border-green-600"
            : "border-red-400",
        )}
        showCloseButton={false}
      >
        <DialogHeader
          className={cn(
            "flex flex-col items-center justify-center gap-4",
            poisoned
              ? "text-green-700 dark:text-green-600"
              : "text-red-700 dark:text-red-400",
          )}
        >
          <FontAwesomeIcon
            icon={poisoned ? faSkull : faCircleXmark}
            size="5x"
          />
          <DialogTitle className="uppercase">
            {poisoned
              ? "Oh no! You've been poisoned!"
              : "Oh no! Your power failed"}
          </DialogTitle>
        </DialogHeader>
        <DialogDescription>
          {poisoned
            ? "You will now lose a life due to the effects of being poisoned."
            : "Your power failed to activate. Its effects have not been applied. Hopefully it will work next time."}
        </DialogDescription>
        <DialogFooter>
          <Button
            onClick={onClose}
            variant="destructive"
            className={cn(poisoned && "bg-green-700! dark:bg-green-600!")}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const lineStyle: Record<CallLine["from"], string> = {
  friend: "self-start bg-sky-100 dark:bg-sky-900",
  player: "self-end bg-gray-100 dark:bg-gray-800",
  notice: "self-center text-red-600 italic dark:text-red-400",
};

const scrollIntoView = (line: HTMLLIElement | null) =>
  line?.scrollIntoView({ block: "nearest" });

/**
 * Shows a Call's transcript and lets the player type or speak to the Friend
 * until the Message Limit, and hang up. Closing the dialog hangs up.
 *
 * @param props - The dialog's props.
 * @param props.call - The Call to show and drive.
 * @returns The Call dialog.
 */
export function CallDialog({ call }: { call: Call }) {
  const { open, friend, callId, transcript, ended, waiting, messagesLeft } =
    call;

  const [draft, setDraft] = useState("");
  const canType = friend !== "" && !ended;
  const canSend = canType && !waiting;

  const send = async (text: string) => {
    if (!(await call.send(text))) setDraft((typed) => typed || text);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(stillOpen) => stillOpen || call.hangUp()}
    >
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 border-2 border-sky-500"
        showCloseButton={false}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="flex flex-col items-center gap-2 text-sky-700 dark:text-sky-500">
          <FontAwesomeIcon icon={faPhone} size="3x" shake={!friend} />
          <DialogTitle className="uppercase">
            {friend || "Ringing…"}
          </DialogTitle>
          <DialogDescription>
            Ask your Friend about the word. They might not be right.
          </DialogDescription>
        </DialogHeader>
        <ol
          className="flex max-h-80 min-h-0 flex-1 flex-col gap-2 overflow-y-auto text-sm"
          aria-live="polite"
          data-private
        >
          {transcript.map((line, i) => (
            <li
              key={i}
              ref={scrollIntoView}
              className={cn(
                "max-w-4/5 rounded-md px-3 py-2",
                lineStyle[line.from],
              )}
            >
              {line.text}
            </li>
          ))}
        </ol>
        <p
          role="status"
          className="text-muted-foreground min-h-5 text-sm italic"
        >
          {waiting && `${friend} is typing…`}
        </p>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();

            const text = draft.trim();

            if (!text || !canSend) return;

            setDraft("");
            void send(text);
          }}
        >
          <input
            aria-label="Message"
            data-private
            placeholder="Ask about the word"
            className="min-w-0 flex-1 rounded-md border border-gray-500 px-3 py-2 text-base focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:outline-none sm:text-sm dark:border-gray-400 dark:focus-visible:ring-sky-400"
            maxLength={MAX_MESSAGE_CHARS}
            disabled={!canType}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          {callId && !ended && (
            <MicButton
              key={callId}
              onText={send}
              onListening={call.setRecording}
              onNotice={call.notice}
              disabled={waiting}
            />
          )}
          <Button type="submit" className="max-sm:h-11" disabled={!canSend}>
            Send
          </Button>
        </form>
        {canType && (
          <p className="text-muted-foreground -mt-2 text-xs">
            {messagesLeft === 1
              ? "1 message left"
              : `${messagesLeft} messages left`}
          </p>
        )}
        <DialogFooter className="flex flex-row justify-center">
          <Button
            variant="destructive"
            className="max-sm:h-11"
            onClick={call.hangUp}
          >
            <FontAwesomeIcon icon={faPhoneSlash} />
            Hang up
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const COUNTDOWN_FROM = 3;

type BombStage = "confirm" | "countdown" | "result";

type BombDialogProps = {
  open: boolean;
  superShield: boolean;
  onCancel: () => void;
  onDetonate: (won: boolean) => void;
};

/**
 * Confirms the 50/50 risk, counts down 3... 2... 1... and explodes at 0.
 * The outcome is applied when the player continues from the result.
 *
 * @param props - The dialog's props.
 * @param props.open - Whether the dialog shows.
 * @param props.superShield - Whether a Super Shield protects the player from the blast.
 * @param props.onCancel - Called when the player backs out before the countdown.
 * @param props.onDetonate - Called with whether the player won once they continue from the result.
 * @returns The bomb dialog.
 */
export function BombDialog({
  open,
  superShield,
  onCancel,
  onDetonate,
}: BombDialogProps) {
  const [stage, setStage] = useState<BombStage>("confirm");
  const [count, setCount] = useState(COUNTDOWN_FROM);
  const [won, setWon] = useState(false);

  useEffect(() => {
    if (stage !== "countdown") return;

    const tick = setTimeout(() => {
      if (count > 1) return setCount(count - 1);

      setWon(Math.random() < 0.5);
      setStage("result");
    }, 1000);

    return () => clearTimeout(tick);
  }, [stage, count]);

  const reset = () => {
    setStage("confirm");
    setCount(COUNTDOWN_FROM);
  };

  return (
    <Dialog open={open}>
      <DialogContent
        className="flex flex-col items-center justify-center gap-6 border-2 border-orange-500 text-center"
        showCloseButton={false}
      >
        {stage === "confirm" && (
          <BombConfirm
            onCancel={() => {
              reset();
              onCancel();
            }}
            onAccept={() => setStage("countdown")}
          />
        )}
        {stage === "countdown" && <BombCountdown count={count} />}
        {stage === "result" && (
          <BombResult
            won={won}
            superShield={superShield}
            onContinue={() => {
              reset();
              onDetonate(won);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type BombConfirmProps = { onCancel: () => void; onAccept: () => void };

function BombConfirm({ onCancel, onAccept }: BombConfirmProps) {
  return (
    <>
      <DialogHeader className="flex flex-col items-center justify-center gap-4 text-orange-700 dark:text-orange-500">
        <FontAwesomeIcon icon={faBomb} size="5x" />
        <DialogTitle className="uppercase">Light the fuse?</DialogTitle>
        <DialogDescription>
          The bomb has a 50/50 chance of winning or losing.
        </DialogDescription>
      </DialogHeader>
      <div className="grid w-full grid-cols-2 gap-4 text-sm">
        <div className="flex flex-col gap-2 rounded-md border-2 border-lime-600 bg-lime-50 p-4 dark:bg-lime-950">
          <p className="font-bold text-lime-700 uppercase dark:text-lime-600">
            If you win
          </p>
          <p>The word is revealed and the round is won.</p>
          <p>You get the word's points plus 1,000 bonus points.</p>
        </div>
        <div className="flex flex-col gap-2 rounded-md border-2 border-red-600 bg-red-50 p-4 dark:bg-red-950">
          <p className="font-bold text-red-700 uppercase dark:text-red-400">
            If you lose
          </p>
          <p>You lose every life and the game ends.</p>
          <p>Only a super shield can save you.</p>
        </div>
      </div>
      <DialogFooter className="flex w-full flex-row justify-center gap-4">
        <Button variant="outline" className="uppercase" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="bg-orange-700 uppercase hover:bg-orange-800 dark:bg-orange-500 dark:hover:bg-orange-600"
          onClick={onAccept}
        >
          Accept
        </Button>
      </DialogFooter>
    </>
  );
}

function BombCountdown({ count }: { count: number }) {
  return (
    <DialogHeader className="flex flex-col items-center justify-center gap-4 text-orange-700 dark:text-orange-500">
      <FontAwesomeIcon icon={faBomb} size="5x" shake />
      <DialogTitle className="text-5xl font-bold" aria-live="assertive">
        {count}...
      </DialogTitle>
      <DialogDescription>The fuse is lit.</DialogDescription>
    </DialogHeader>
  );
}

type BombResultProps = {
  won: boolean;
  superShield: boolean;
  onContinue: () => void;
};

const bombResultText = (won: boolean, superShield: boolean) => {
  if (won)
    return "The bomb blew the word wide open. 1,000 bonus points are yours.";

  if (superShield) return "Your super shield saved you from the blast.";

  return "The blast caught you. Game over.";
};

function BombResult({ won, superShield, onContinue }: BombResultProps) {
  return (
    <>
      <DialogHeader
        className={cn(
          "flex flex-col items-center justify-center gap-4",
          won
            ? "text-lime-700 dark:text-lime-600"
            : "text-red-700 dark:text-red-400",
        )}
      >
        <FontAwesomeIcon icon={faBomb} size="5x" beatFade />
        <DialogTitle className="uppercase">
          {won ? "Boom! You won" : "Boom! You lost"}
        </DialogTitle>
        <DialogDescription>
          {bombResultText(won, superShield)}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button className="uppercase" onClick={onContinue}>
          Continue
        </Button>
      </DialogFooter>
    </>
  );
}
