import { faMicrophone } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// lib.dom has the events but not the recogniser itself
type Recognition = {
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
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

/** Speech input for one Call through the browser's Web Speech. */
function useSpeechInput({ onText, onListening }: Required<MicButtonProps>) {
  const [listening, setListening] = useState(false);

  const reportListening = useEffectEvent(onListening);

  useEffect(() => {
    reportListening(listening);
  }, [listening]);

  const stop = useRef(() => {});
  // Turns the mic off without sending anything, for when the Call ends
  const release = useRef(() => {});

  useEffect(() => () => release.current(), []);

  const heard = (text: string) => {
    const words = text.trim();

    if (words) onText(words);
  };

  const recognise = (Recognition: RecognitionConstructor) => {
    const recognition = new Recognition();

    recognition.lang = "en-GB";
    recognition.onresult = (event) =>
      heard(event.results[0]?.[0]?.transcript ?? "");
    recognition.onend = () => setListening(false);

    stop.current = () => recognition.stop();
    release.current = () => {
      recognition.onresult = null;
      recognition.abort();
    };

    setListening(true);
    recognition.start();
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
};

/** Hidden when the browser cannot recognise speech. */
export function MicButton({ onText, onListening = () => {} }: MicButtonProps) {
  const mic = useSpeechInput({ onText, onListening });

  if (!mic.available) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Speak"
      aria-pressed={mic.listening}
      title={mic.listening ? "Stop speaking" : "Speak"}
      className={cn(mic.listening && "animate-pulse text-red-600")}
      onClick={mic.toggle}
    >
      <FontAwesomeIcon icon={faMicrophone} />
    </Button>
  );
}
