import { faMicrophone, faStop } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { MAX_MESSAGE_CHARS } from "@/lib/friendApi";
import { cn } from "@/lib/utils";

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

const speechErrors: Partial<Record<SpeechRecognitionErrorCode, string>> = {
  "not-allowed": BLOCKED,
  "service-not-allowed": BLOCKED,
  "no-speech": "Didn't catch that. Try again, or type instead.",
};

/**
 * Runs speech input for one Call through the browser's Web Speech. The mic
 * turns off without sending anything when the Call ends, or when disabled
 * mid-sentence because the player sent a typed message.
 *
 * @param props - The mic's handlers and state.
 * @param props.onText - Called with what the player said.
 * @param props.onListening - Told when listening starts and stops.
 * @param props.onNotice - Told why speech couldn't be sent.
 * @param props.disabled - Whether speech input is off.
 * @returns available, listening and toggle.
 */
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
  const release = useRef(() => {});

  useEffect(() => () => release.current(), []);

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
  onListening?: (on: boolean) => void;
  onNotice?: (text: string) => void;
  disabled?: boolean;
};

/**
 * Toggles speech input for a Call. Hidden when the browser cannot recognise speech.
 *
 * @param props - The button's props.
 * @param props.onText - Called with what the player said.
 * @param props.onListening - Told when listening starts and stops, so the Call doesn't go idle meanwhile.
 * @param props.onNotice - Told why speech couldn't be sent: too long, a blocked mic, or nothing heard.
 * @param props.disabled - Whether the button is off, such as while the Friend is typing, so the player can't stack messages.
 * @returns The mic button, or null without speech recognition.
 */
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
