import { useAccount } from "@/hooks/useAccount";
import { useSaveScore } from "@/hooks/useSaveScore";
import { endGame, resetGame } from "@/lib/utils";
import { useGameStore, useUserStore } from "@/store/gameStore";
import { levels } from "@/types/game-types";

import { DisplayControls } from "./displayControls";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "./ui/menubar";

const headerControl =
  "hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground flex cursor-pointer items-center rounded-sm px-2 py-1 text-sm font-medium outline-hidden select-none pointer-coarse:min-h-11";

interface ConfirmLeaveProps {
  trigger: string;
  title: string;
  action: string;
  onContinue: () => void | Promise<void>;
  children: React.ReactNode;
}

function ConfirmLeave({
  trigger,
  title,
  action,
  onContinue,
  children,
}: ConfirmLeaveProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className={headerControl}>
          {trigger}
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={onContinue}>{action}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The game's header: Restart, Home, the Difficulty menu, Sign in or out and
 * the display buttons.
 * Every way out of the game saves a signed-in player's score first, and the
 * ones that end the game ask before they do.
 *
 * @returns The header, wrapping onto more lines on narrow screens.
 */
export function HeaderMenu() {
  const { difficulty, setDifficulty } = useGameStore();
  const { unsaved } = useUserStore();
  const { isSignedIn, claimedName, signIn, signOut } = useAccount();
  const saveScore = useSaveScore();
  const filteredLevels = levels.filter((level) => level !== difficulty);

  return (
    <header className="bg-background sticky top-0 w-full rounded-md border p-1 shadow-xs">
      <nav
        aria-label="Game"
        className="flex flex-wrap items-center justify-center gap-1"
      >
        <button
          type="button"
          className={headerControl}
          onClick={() => {
            void saveScore();
            resetGame();
          }}
        >
          Restart
        </button>
        <ConfirmLeave
          trigger="Home"
          title="Leave this game?"
          action="Go home"
          onContinue={() => {
            void saveScore();
            endGame();
          }}
        >
          Going home ends this game.
        </ConfirmLeave>
        <Menubar className="h-auto border-0 p-0 shadow-none">
          <MenubarMenu>
            <MenubarTrigger className="cursor-pointer pointer-coarse:min-h-11">
              Difficulty
            </MenubarTrigger>
            <MenubarContent>
              <MenubarSub>
                <MenubarSubTrigger className="capitalize">
                  {difficulty}
                </MenubarSubTrigger>
                <MenubarSubContent>
                  {filteredLevels.map((level) => (
                    <MenubarItem
                      key={level}
                      className="capitalize"
                      onClick={() => {
                        void saveScore();
                        setDifficulty(level);
                      }}
                    >
                      {level}
                    </MenubarItem>
                  ))}
                </MenubarSubContent>
              </MenubarSub>
            </MenubarContent>
          </MenubarMenu>
        </Menubar>
        {claimedName && (
          <span className="text-muted-foreground hidden max-w-32 truncate px-2 text-sm sm:inline">
            <span className="sr-only">Signed in as </span>
            {claimedName}
          </span>
        )}
        {isSignedIn ? (
          <ConfirmLeave
            trigger="Sign out"
            title="Sign out and end this game?"
            action="Sign out"
            onContinue={async () => {
              await saveScore();
              endGame();
              signOut();
            }}
          >
            {unsaved
              ? "This game's score won't be saved."
              : "Your Best Score is saved."}
          </ConfirmLeave>
        ) : (
          <ConfirmLeave
            trigger="Sign in"
            title="Sign in and end this game?"
            action="Sign in"
            onContinue={signIn}
          >
            Signing in ends this game, and its score won't be saved.
          </ConfirmLeave>
        )}
        <DisplayControls />
      </nav>
    </header>
  );
}
