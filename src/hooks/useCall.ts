import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { useAutoClose } from "@/hooks/useRoundTimers";
import {
  FRIEND_TIMEOUT_MS,
  IDLE_LINE,
  IDLE_MS,
  type MessageReply,
  type StartReply,
} from "@/lib/friendApi";
import { useGameStore, useUserStore } from "@/store/gameStore";
import type { CallLine, LevelKey } from "@/types/game-types";

const postFriend = async <Reply>(
  operation: string,
  body: Record<string, string>,
): Promise<Reply> => {
  const res = await fetch(`/api/friend/${operation}`, {
    method: "POST",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(FRIEND_TIMEOUT_MS),
  });

  if (!res.ok) throw new Error(`Friend API ${operation} failed: ${res.status}`);

  return res.json();
};

// The Friend's voice; if the browser blocks playback the text still shows
const playVoice = (audio?: string) => {
  if (!audio) return null;

  const voice = new Audio(audio);

  voice.play().catch(() => {});

  return voice;
};

// Plays the Friend's lines, and silences them when the Call ends or the game unmounts
function useFriendVoice() {
  const playing = useRef<HTMLAudioElement | null>(null);

  const stop = () => playing.current?.pause();

  useEffect(() => () => playing.current?.pause(), []);

  return {
    play: (audio?: string) => {
      stop();
      playing.current = playVoice(audio);
    },
    stop,
  };
}

/**
 * Phone a Friend's Call. The round timer is paused while it is open. The
 * Power is only used up once the Friend has answered; hanging up first, or a
 * Call that fails to connect, gives it back.
 */
export function useCall(difficulty: LevelKey) {
  const { category, round, setRound } = useGameStore();
  const { cancelPower } = useUserStore();

  const [open, setOpen] = useState(false);
  const [friend, setFriend] = useState("");
  const [callId, setCallId] = useState("");
  const [transcript, setTranscript] = useState<CallLine[]>([]);
  const noAnswer = useNoAnswer();
  // The mic is recording; the player is talking, so the Call isn't idle
  const [recording, setRecording] = useState(false);

  // Bumped on every start and Hang-up so a late answer can tell it is stale
  const attempt = useRef(0);

  // The Friend's Hang-up line stays on screen briefly before the Call closes
  const [friendHungUp, setFriendHungUp] = useState(false);

  const voice = useFriendVoice();

  useAutoClose(friendHungUp, () => close(true), HANG_UP_LINGER_MS);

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
    setOpen(false);
    setFriendHungUp(false);
    setRecording(false);
    message.stopWaiting();
    setRound({ timerPaused: false });

    if (!answered) cancelPower("Phone a Friend");
  };

  const hangUpOn = (id: string) =>
    postFriend("hang-up", { callId: id }).catch(() => {});

  const startCall = async () => {
    const thisAttempt = ++attempt.current;

    setOpen(true);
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
    noAnswer: noAnswer.showing,
    startCall,
    send: (text: string) => message.send(callId, text),
    hangUp,
    setRecording,
  };
}

const HANG_UP_LINGER_MS = 3000;

// The No Answer notice, which closes on its own after a moment
function useNoAnswer() {
  const [showing, setShowing] = useState(false);

  useAutoClose(showing, () => setShowing(false), 3000);

  return { showing, show: () => setShowing(true) };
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
 * One message to the Friend and their reply, and whether the player is still
 * waiting on it. A reply that fails or times out is a lost connection.
 */
function useCallMessage(
  attempt: RefObject<number>,
  { say, play, hangUp }: CallSide,
) {
  const [waiting, setWaiting] = useState(false);

  const send = async (callId: string, text: string) => {
    const thisAttempt = attempt.current;

    say({ from: "player", text });
    setWaiting(true);

    const answer = await postFriend<MessageReply>("message", {
      callId,
      text,
    }).catch(() => undefined);

    // The player hung up while the Friend was thinking
    if (attempt.current !== thisAttempt) return;

    setWaiting(false);

    if (!answer) return say(CONNECTION_LOST);

    say({ from: "friend", text: answer.reply });
    play(answer.audio);

    if (answer.hangUp) hangUp();
  };

  return { waiting, send, stopWaiting: () => setWaiting(false) };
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
