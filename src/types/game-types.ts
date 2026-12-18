import type { ReactNode } from "react";

export const levels = ["easy", "medium", "hard", "executioner"] as const;

export type LevelKey = (typeof levels)[number];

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

// One line of a Call transcript; a notice comes from the game, not either side
export type CallLine = { from: "friend" | "player" | "notice"; text: string };

// What the Call dialog shows of a Call, and what it can do to it
export type Call = {
  open: boolean;
  // Empty until the Friend answers
  friend: string;
  // Empty until the Friend answers; a new one gives the mic a fresh start
  callId: string;
  transcript: CallLine[];
  // The Friend has hung up; their last line shows briefly before the Call closes
  ended: boolean;
  // The player's message is on its way and the Friend hasn't replied yet
  waiting: boolean;
  // Messages the player can still send before the Message Limit
  messagesLeft: number;
  // Resolves false when the connection was lost and the message can be resent
  send: (text: string) => Promise<boolean>;
  hangUp: () => void;
  setRecording: (on: boolean) => void;
  // Tells the player something about the Call, such as why speech wasn't sent
  notice: (text: string) => void;
};

export type Shields = { shield: boolean; superShield: boolean };
