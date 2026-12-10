/**
 * What the Friend API and the Call dialog agree on. Both the server and the
 * browser bundle import this, so it must never import server-only code.
 */

// A Call with no player message for this long gets an idle Hang-up
export const IDLE_MS = 45_000;

// How long the browser waits on the Friend API. Longer than the server's
// slowest path (Kev 10 s, chat model 20 s, then Fish TTS 8 s), so the server
// gives up and answers first whenever it can.
export const FRIEND_TIMEOUT_MS = 45_000;

// The most messages the player can send in one Call; at the last one the
// Friend hangs up
export const MESSAGE_LIMIT = 10;

// Keeps prompts small and cheap; the Call input has the same maxLength
export const MAX_MESSAGE_CHARS = 200;

// The Friend has already gone, so no model call (and no credits) is spent
export const IDLE_LINE = "Hello? Are you still there? I'll let you go. Bye!";

// Whether Phone a Friend can work right now; the game hides it when not
export const FRIEND_STATUS_PATH = "/api/friend/status";

// 200 from GET FRIEND_STATUS_PATH
export type StatusReply = { available: boolean };

export type HangUpReason = "limit" | "idle" | "rude" | "jailbreak";

// 200 from POST /api/friend/start; no audio when TTS fails
export type StartReply = {
  callId: string;
  friend: string;
  reply: string;
  audio?: string;
};

// 200 from POST /api/friend/message; hangUp is set when the Friend ends the Call
export type MessageReply = {
  reply: string;
  audio?: string;
  hangUp?: HangUpReason;
};
