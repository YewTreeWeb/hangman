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

export type CallLine = { from: "friend" | "player" | "notice"; text: string };

export type Call = {
  open: boolean;
  friend: string;
  callId: string;
  transcript: CallLine[];
  ended: boolean;
  waiting: boolean;
  messagesLeft: number;
  send: (text: string) => Promise<boolean>;
  hangUp: () => void;
  setRecording: (on: boolean) => void;
  notice: (text: string) => void;
};

export type Shields = { shield: boolean; superShield: boolean };
