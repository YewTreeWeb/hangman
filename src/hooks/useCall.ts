import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { useAutoClose } from "@/hooks/useRoundTimers";
import {
  FRIEND_STATUS_PATH,
  FRIEND_TIMEOUT_MS,
  IDLE_LINE,
  IDLE_MS,
  MESSAGE_LIMIT,
  type MessageReply,
  type StartReply,
  type StatusReply,
} from "@/lib/friendApi";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type { CallLine, LevelKey } from "@/types/game-types";

// A Call that connects or fails within this never shows Ringing, so No Answer
// doesn't flash the Call dialog first; under half a second still feels instant
const RING_DELAY_MS = 400;

const callFriend = async (operation: string, body: Record<string, string>) => {
  const res = await fetch(`/api/friend/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(FRIEND_TIMEOUT_MS),
  });

  if (!res.ok) throw new Error(`Friend API ${operation} failed: ${res.status}`);

  return res;
};

const postFriend = async <Reply>(
  operation: string,
  body: Record<string, string>,
): Promise<Reply> => (await callFriend(operation, body)).json();

// No reply needed: the Call carries on, or has already ended, either way
const tellFriend = (operation: string, callId: string) =>
  void callFriend(operation, { callId }).catch(() => {});

// Plays the Friend's lines, and silences them when the Call ends or the game unmounts
function useFriendVoice() {
  const playing = useRef<HTMLAudioElement | null>(null);

  const stop = () => playing.current?.pause();

  useEffect(() => () => playing.current?.pause(), []);

  return {
    play: (audio?: string) => {
      stop();
      playing.current = audio ? new Audio(audio) : null;
      // If the browser blocks playback the text still shows
      playing.current?.play().catch(() => {});
    },
    stop,
  };
}

/**
 * Runs Phone a Friend's Call. The round timer is paused while it is open. The
 * Power is only used up once the Friend has answered; hanging up first, or a
 * Call that fails to connect, gives it back.
 *
 * @param difficulty - The level, sent so the Friend's help can match it.
 * @returns The Call's state for the Call dialog, and startCall, send, hangUp,
 * setRecording and notice to drive it.
 */
export function useCall(difficulty: LevelKey) {
  const { category, round, setRound } = useGameStore();
  const { cancelPower } = useUserStore();

  const [friend, setFriend] = useState("");
  const [callId, setCallId] = useState("");
  const { calling, setCalling, open } = useCallShowing(callId !== "");
  const [transcript, setTranscript] = useState<CallLine[]>([]);
  const noAnswer = useNoAnswer();
  // The mic is recording; the player is talking, so the Call isn't idle
  const [recording, setRecording] = useState(false);

  // Bumped on every start and Hang-up so a late answer can tell it is stale
  const attempt = useRef(0);

  // The Friend's Hang-up line stays on screen briefly before the Call closes
  const [friendHungUp, setFriendHungUp] = useState(false);

  const voice = useFriendVoice();

  useAutoClose(friendHungUp, () => close(true));

  const say = (line: CallLine) => setTranscript((prev) => [...prev, line]);

  const message = useCallMessage(attempt, {
    say,
    play: voice.play,
    hangUp: () => setFriendHungUp(true),
  });

  useIdleHangUp(
    open && callId !== "" && !friendHungUp && !recording && !message.waiting,
    transcript.length,
    () => {
      hangUpOn(callId);
      say({ from: "friend", text: IDLE_LINE });
      setFriendHungUp(true);
    },
  );

  const close = (answered: boolean) => {
    attempt.current += 1;
    voice.stop();
    setCalling(false);
    setFriendHungUp(false);
    setRecording(false);
    message.reset();
    setRound({ timerPaused: false });

    if (!answered) cancelPower("Phone a Friend");
  };

  const hangUpOn = (id: string) => tellFriend("hang-up", id);

  // Speaking counts as activity, so the server's idle clock restarts too
  const record = (on: boolean) => {
    if (on === recording) return;

    setRecording(on);
    tellFriend("activity", callId);
  };

  const startCall = async () => {
    if (calling) return;

    const thisAttempt = ++attempt.current;

    setCalling(true);
    setFriend("");
    setCallId("");
    setTranscript([]);
    setRound({ timerPaused: true });

    try {
      const answer = await postFriend<StartReply>("start", {
        word: round.word,
        category,
        difficulty,
      });

      // The player hung up while it rang; end the Call the server just opened
      if (attempt.current !== thisAttempt) return hangUpOn(answer.callId);

      setCallId(answer.callId);
      setFriend(answer.friend);
      say({ from: "friend", text: answer.reply });
      voice.play(answer.audio);
    } catch {
      if (attempt.current !== thisAttempt) return;

      close(false);
      noAnswer.show();
    }
  };

  const hangUp = () => {
    if (callId) hangUpOn(callId);

    close(callId !== "");
  };

  return {
    open,
    friend,
    callId,
    transcript,
    ended: friendHungUp,
    waiting: message.waiting,
    messagesLeft: MESSAGE_LIMIT - message.answered,
    noAnswer: noAnswer.showing,
    closeNoAnswer: noAnswer.hide,
    startCall,
    send: (text: string) => message.send(callId, text),
    hangUp,
    setRecording: record,
    notice: (text: string) => say({ from: "notice", text }),
  };
}

/**
 * Tracks whether a Call is under way, from Phone a Friend until it closes, and
 * whether its dialog shows: once the Friend answers, or as Ringing once they
 * have been slow to. A Call that fails fast never shows at all.
 *
 * @param answered - Whether the Friend has answered.
 * @returns calling and setCalling, and open, whether the dialog shows.
 */
function useCallShowing(answered: boolean) {
  const [calling, setCalling] = useState(false);
  const [ringing, setRinging] = useState(false);
  const dialling = calling && !answered;

  useEffect(() => {
    if (!dialling) return;

    const timer = setTimeout(() => setRinging(true), RING_DELAY_MS);

    return () => {
      clearTimeout(timer);
      setRinging(false);
    };
  }, [dialling]);

  return { calling, setCalling, open: calling && (answered || ringing) };
}

// The No Answer notice, which closes on its own after a moment
function useNoAnswer() {
  const [showing, setShowing] = useState(false);

  useAutoClose(showing, () => setShowing(false));

  return {
    showing,
    show: () => setShowing(true),
    hide: () => setShowing(false),
  };
}

// Shown when a reply fails or times out; the Call stays open so they can retry
const CONNECTION_LOST: CallLine = {
  from: "notice",
  text: "Connection lost. Try sending that again.",
};

type CallSide = {
  say: (line: CallLine) => void;
  play: (audio?: string) => void;
  hangUp: () => void;
};

/**
 * Sends one message to the Friend and shows their reply, tracking whether the
 * player is still waiting on it. A reply that fails or times out is a lost
 * connection, and send resolves false so the message can be sent again.
 *
 * @param attempt - Bumped on every start and Hang-up, so a late reply can tell it is stale.
 * @param side - What the message can do to the Call.
 * @param side.say - Adds a line to the transcript.
 * @param side.play - Plays the Friend's voice.
 * @param side.hangUp - Ends the Call when the Friend hangs up.
 * @returns waiting, answered (replies so far), send and reset.
 */
function useCallMessage(
  attempt: RefObject<number>,
  { say, play, hangUp }: CallSide,
) {
  const [waiting, setWaiting] = useState(false);
  // Messages the Friend replied to; lost ones don't count
  const [answered, setAnswered] = useState(0);

  const send = async (callId: string, text: string) => {
    const thisAttempt = attempt.current;

    say({ from: "player", text });
    setWaiting(true);

    const answer = await postFriend<MessageReply>("message", {
      callId,
      text,
    }).catch(() => undefined);

    // The player hung up while the Friend was thinking
    if (attempt.current !== thisAttempt) return true;

    setWaiting(false);

    if (!answer) {
      say(CONNECTION_LOST);

      return false;
    }

    setAnswered((count) => count + 1);
    say({ from: "friend", text: answer.reply });
    play(answer.audio);

    if (answer.hangUp) hangUp();

    return true;
  };

  return {
    waiting,
    answered,
    send,
    reset: () => {
      setWaiting(false);
      setAnswered(0);
    },
  };
}

const checkFriend = async () => {
  const res = await fetch(FRIEND_STATUS_PATH, {
    signal: AbortSignal.timeout(FRIEND_TIMEOUT_MS),
  });

  if (!res.ok) return false;

  const status: StatusReply = await res.json();

  return status.available === true;
};

/**
 * Checks whether a Call can work right now, again for each new word. Unknown
 * counts as no, so Phone a Friend is only offered once the server says yes.
 *
 * @param word - The round's word; a new word checks again.
 * @returns Whether Phone a Friend is available.
 */
export function useFriendAvailable(word: string) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let latest = true;

    checkFriend()
      .catch(() => false)
      .then((yes) => {
        if (latest) setAvailable(yes);
      });

    return () => {
      latest = false;
    };
  }, [word]);

  return available;
}

// Fires after IDLE_MS with no new activity while watching
function useIdleHangUp(
  watching: boolean,
  activity: number,
  onIdle: () => void,
) {
  const fire = useEffectEvent(onIdle);

  useEffect(() => {
    if (!watching) return;

    const timer = setTimeout(fire, IDLE_MS);

    return () => clearTimeout(timer);
  }, [watching, activity]);
}
