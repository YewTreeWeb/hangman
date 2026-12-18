/**
 * What the Friend API and the Call dialog agree on. Both the server and the
 * browser bundle import this, so it must never import server-only code.
 */

export const IDLE_MS = 45_000;

export const FRIEND_TIMEOUT_MS = 45_000;

export const MESSAGE_LIMIT = 10;

export const MAX_MESSAGE_CHARS = 200;

export const IDLE_LINE = "Hello? Are you still there? I'll let you go. Bye!";

export const FRIEND_STATUS_PATH = "/api/friend/status";

export type StatusReply = { available: boolean };

export type HangUpReason = "limit" | "idle" | "rude" | "jailbreak";

export type StartReply = {
  callId: string;
  friend: string;
  reply: string;
  audio?: string;
};

export type MessageReply = {
  reply: string;
  audio?: string;
  hangUp?: HangUpReason;
};
