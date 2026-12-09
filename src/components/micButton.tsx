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

type Engine = "fish" | "web-speech" | "none";

const speechRecognition = () =>
  window.SpeechRecognition ?? window.webkitSpeechRecognition;

const fallbackEngine = (): Engine =>
  speechRecognition() ? "web-speech" : "none";

const firstEngine = (): Engine =>
  "MediaRecorder" in window && "mediaDevices" in navigator
    ? "fish"
    : fallbackEngine();

const transcribe = async (callId: string, audio: Blob) => {
  const form = new FormData();

  form.append("callId", callId);
  form.append("audio", audio);

  const res = await fetch("/api/friend/transcribe", {
    method: "POST",
    body: form,
  });

  if (!res.ok) throw new Error(`Transcribe failed: ${res.status}`);

  const body: { text: string } = await res.json();

  return body.text;
};

/**
 * Speech input for one Call. Records for Fish ASR on the server; after any
 * ASR failure it uses the browser's Web Speech for the rest of the Call, and
 * with neither it reports itself unavailable.
 */
function useSpeechInput(
  callId: string,
  { onText, onListening, onMissed }: Required<Omit<MicButtonProps, "callId">>,
) {
  const [engine, setEngine] = useState(firstEngine);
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

  const fallBack = () => {
    setListening(false);
    setEngine(fallbackEngine());
  };

  const record = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];

    const micOff = () => stream.getTracks().forEach((track) => track.stop());

    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => {
      micOff();
      setListening(false);
      transcribe(callId, new Blob(chunks, { type: recorder.mimeType }))
        .then(heard)
        .catch(() => {
          fallBack();
          onMissed();
        });
    };

    stop.current = () => recorder.stop();
    release.current = () => {
      recorder.onstop = micOff;

      if (recorder.state !== "inactive") recorder.stop();
    };

    recorder.start();
    setListening(true);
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

    if (engine === "fish") record().catch(fallBack);
    else if (Recognition) recognise(Recognition);
  };

  return { available: engine !== "none", listening, toggle };
}

type MicButtonProps = {
  callId: string;
  onText: (text: string) => void;
  // Told when recording starts and stops, so the Call doesn't go idle meanwhile
  onListening?: (on: boolean) => void;
  // A recording was lost to an ASR failure, so the player must say it again
  onMissed?: () => void;
};

/** Hidden when the browser can neither record nor recognise speech. */
export function MicButton({
  callId,
  onText,
  onListening = () => {},
  onMissed = () => {},
}: MicButtonProps) {
  const mic = useSpeechInput(callId, { onText, onListening, onMissed });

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
