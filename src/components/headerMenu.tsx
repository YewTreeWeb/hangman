import { useAuth } from "react-oidc-context";

import { useSaveScore } from "@/hooks/useSaveScore";
import { endGame, levelOptions, resetGame } from "@/lib/utils";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type { LevelKey } from "@/types/game-types";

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

// Asks before leaving the game; children explain what the player loses
function ConfirmLeave({
  trigger,
  onContinue,
  children,
}: {
  trigger: string;
  onContinue: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog>
      <DialogTrigger>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Are you absolutely sure?</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={onContinue}>Continue</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function HeaderMenu() {
  const { difficulty, setDifficulty } = useGameStore();
  const auth = useAuth();
  const saveScore = useSaveScore();
  // Only a name Play claimed for the account; a player whose token couldn't
  // be renewed plays as a guest and has none
  const { claimedName } = useUserStore();
  // SAFETY: levelOptions is a Record<LevelKey, ...> literal, so its keys are exactly the LevelKey values
  const levels = Object.keys(levelOptions) as LevelKey[];
  const filteredLevels = levels.filter((level) => level !== difficulty);

  return (
    <Menubar className="sticky top-0 flex w-full items-center justify-center">
      <MenubarMenu>
        <MenubarTrigger
          className="hover:cursor-pointer"
          onClick={() => {
            saveScore();
            resetGame();
          }}
        >
          Restart
        </MenubarTrigger>
      </MenubarMenu>
      <MenubarMenu>
        <ConfirmLeave
          trigger="Home"
          onContinue={() => {
            saveScore();
            endGame();
          }}
        >
          If you go back to the home page, your current game progress will be
          lost. Are you sure you want to continue?
        </ConfirmLeave>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger className="hover:cursor-pointer">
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
                    saveScore();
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
      {auth.isAuthenticated && claimedName && (
        <span className="text-muted-foreground px-2 text-sm">
          {claimedName}
        </span>
      )}
      <MenubarMenu>
        {auth.isAuthenticated ? (
          <MenubarTrigger
            className="hover:cursor-pointer"
            onClick={() => {
              // Zitadel sends the player back to the app root, which then shows the home page
              saveScore();
              endGame();
              void auth.signoutRedirect();
            }}
          >
            Sign out
          </MenubarTrigger>
        ) : (
          // A guest's score isn't saved, so signing in ends the game for good
          <ConfirmLeave
            trigger="Sign in"
            onContinue={() => void auth.signinRedirect()}
          >
            Signing in takes you away from this game, so your game will end and
            its score won't be saved. Are you sure you want to continue?
          </ConfirmLeave>
        )}
      </MenubarMenu>
    </Menubar>
  );
}
