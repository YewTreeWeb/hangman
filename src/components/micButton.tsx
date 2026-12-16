import { faMicrophone, faStop } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { MAX_MESSAGE_CHARS } from "@/lib/friendApi";
import { cn } from "@/lib/utils";

// lib.dom has the events but not the recogniser itself
type Recognition = {
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type RecognitionConstructor = new () => Recognition;

declare global {
  interface Window {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  }
}

const speechRecognition = () =>
  window.SpeechRecognition ?? window.webkitSpeechRecognition;

const NOT_WORKING = "Speech input isn't working. Type your question instead.";

const BLOCKED =
  "The microphone is blocked. Allow it in your browser, or type instead.";

// Web Speech error codes the player can do something about; the rest aren't working
const speechErrors: Partial<Record<SpeechRecognitionErrorCode, string>> = {
  "not-allowed": BLOCKED,
  "service-not-allowed": BLOCKED,
  "no-speech": "Didn't catch that. Try again, or type instead.",
};

/** Speech input for one Call through the browser's Web Speech. */
function useSpeechInput({
  onText,
  onListening,
  onNotice,
  disabled,
}: Required<MicButtonProps>) {
  const [listening, setListening] = useState(false);

  const reportListening = useEffectEvent(onListening);

  useEffect(() => {
    reportListening(listening);
  }, [listening]);

  const stop = useRef(() => {});
  // Turns the mic off without sending anything, for when the Call ends
  const release = useRef(() => {});

  useEffect(() => () => release.current(), []);

  // Disabled mid-sentence (the player sent a typed message), so drop the speech
  useEffect(() => {
    if (disabled) release.current();
  }, [disabled]);

  const recognise = (Recognition: RecognitionConstructor) => {
    const recognition = new Recognition();

    recognition.lang = "en-GB";
    recognition.onresult = (event) => {
      const words = event.results[0]?.[0]?.transcript.trim();

      if (!words) return;

      if (words.length > MAX_MESSAGE_CHARS)
        return onNotice(
          `That was over ${MAX_MESSAGE_CHARS} characters. Try a shorter question.`,
        );

      onText(words);
    };

    recognition.onerror = (event) =>
      onNotice(speechErrors[event.error] ?? NOT_WORKING);
    recognition.onend = () => setListening(false);

    stop.current = () => recognition.stop();
    release.current = () => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.abort();
      setListening(false);
    };

    try {
      recognition.start();
      setListening(true);
    } catch {
      onNotice(NOT_WORKING);
    }
  };

  const toggle = () => {
    if (listening) return stop.current();

    const Recognition = speechRecognition();

    if (Recognition) recognise(Recognition);
  };

  return { available: speechRecognition() !== undefined, listening, toggle };
}

type MicButtonProps = {
  onText: (text: string) => void;
  // Told when listening starts and stops, so the Call doesn't go idle meanwhile
  onListening?: (on: boolean) => void;
  // Why speech couldn't be sent: too long, a blocked mic, or nothing heard
  onNotice?: (text: string) => void;
  // While the Friend is typing, so the player can't stack messages
  disabled?: boolean;
};

/** Hidden when the browser cannot recognise speech. */
export function MicButton({
  onText,
  onListening = () => {},
  onNotice = () => {},
  disabled = false,
}: MicButtonProps) {
  const mic = useSpeechInput({ onText, onListening, onNotice, disabled });

  if (!mic.available) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Speak"
      aria-pressed={mic.listening}
      disabled={disabled}
      title={mic.listening ? "Stop speaking" : "Speak"}
      className={cn(
        "max-sm:size-11",
        mic.listening && "text-red-600 motion-safe:animate-pulse",
      )}
      onClick={mic.toggle}
    >
      <FontAwesomeIcon icon={mic.listening ? faStop : faMicrophone} />
    </Button>
  );
}
