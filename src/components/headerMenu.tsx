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

export function HeaderMenu() {
  const { difficulty, setDifficulty } = useGameStore();
  const auth = useAuth();
  const saveScore = useSaveScore();
  // The game page is only reached through Play, which claims a signed-in
  // player's name first, so this is their claimed Player Name
  const { name } = useUserStore();
  // SAFETY: levelOptions is a Record<LevelKey, ...> literal, so its keys are exactly the LevelKey values
  const levels = Object.keys(levelOptions) as LevelKey[];
  const filteredLevels = levels.filter((level) => level !== difficulty);

  return (
    <Menubar className="sticky top-0 flex w-full items-center justify-center">
      <MenubarMenu>
        <MenubarTrigger
          className="hover:cursor-pointer"
          onClick={() => resetGame()}
        >
          Restart
        </MenubarTrigger>
      </MenubarMenu>
      <MenubarMenu>
        <Dialog>
          <DialogTrigger>Home</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Are you absolutely sure?</DialogTitle>
              <DialogDescription>
                If you go back to the home page, your current game progress will
                be lost. Are you sure you want to continue?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button
                onClick={() => {
                  saveScore();
                  endGame();
                }}
              >
                Continue
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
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
      {auth.isAuthenticated && (
        <span className="text-muted-foreground px-2 text-sm">{name}</span>
      )}
      <MenubarMenu>
        {auth.isAuthenticated ? (
          <MenubarTrigger
            className="hover:cursor-pointer"
            onClick={() => {
              // Zitadel sends the player back to the app root, which then shows the home page
              endGame();
              void auth.signoutRedirect();
            }}
          >
            Sign out
          </MenubarTrigger>
        ) : (
          <MenubarTrigger
            className="hover:cursor-pointer"
            onClick={() => void auth.signinRedirect()}
          >
            Sign in
          </MenubarTrigger>
        )}
      </MenubarMenu>
    </Menubar>
  );
}
