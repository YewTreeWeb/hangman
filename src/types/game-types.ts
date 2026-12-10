import type { ReactNode } from "react";

export type LevelTypes = "Easy" | "Medium" | "Hard" | "Executioner";

export type LevelKey = Lowercase<LevelTypes>;

export type GamePageProps = "home" | "game" | "result";

export type PowerTypes = {
  name: string;
  description: string;
  Icon: () => ReactNode;
  active: boolean;
  multiUse?: boolean;
  uses?: number;
  locked?: boolean;
  toUnlock?: number;
  onUse: () => void;
  weight?: number;
  className?: string;
};

// One line of a Phone a Friend Call transcript
// A notice comes from the game, not either side of the Call
export type CallLine = { from: "friend" | "player" | "notice"; text: string };

export type Shields = { shield: boolean; superShield: boolean };
