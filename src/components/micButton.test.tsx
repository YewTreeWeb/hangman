import { afterEach, expect, spyOn, test } from "bun:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { MicButton } from "./micButton";

// Stands in for the browser's MediaRecorder: stopping hands over one chunk
class FakeRecorder {
  static stopped = 0;
  mimeType = "audio/webm";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  start() {}

  stop() {
    FakeRecorder.stopped += 1;
    this.ondataavailable?.({ data: new Blob(["speech"]) });
    this.onstop?.();
  }
}

type FakeResults = { results: { transcript: string }[][] };

// Stands in for Web Speech: hears one phrase as soon as it starts
class FakeRecognition {
  lang = "";
  onresult: ((event: FakeResults) => void) | null = null;
  onend: (() => void) | null = null;

  start() {
    this.onresult?.({ results: [[{ transcript: "Is it a dog?" }]] });
    this.onend?.();
  }

  stop() {}

  abort() {}
}

const canRecord = () => {
  Object.defineProperty(window, "MediaRecorder", {
    value: FakeRecorder,
    configurable: true,
  });
  Object.defineProperty(navigator, "mediaDevices", {
    value: { getUserMedia: async () => ({ getTracks: () => [] }) },
    configurable: true,
  });
};

const canRecognise = () =>
  Object.defineProperty(window, "SpeechRecognition", {
    value: FakeRecognition,
    configurable: true,
  });

afterEach(() => {
  for (const name of ["MediaRecorder", "SpeechRecognition"])
    Reflect.deleteProperty(window, name);

  Reflect.deleteProperty(navigator, "mediaDevices");
  FakeRecorder.stopped = 0;
});

// Answers /api/friend/transcribe and records each form it was sent
const fakeTranscribe = (status = 200) => {
  const forms: FormData[] = [];

  const fn = async (_input: RequestInfo | URL, init?: RequestInit) => {
    // SAFETY: the mic always posts a FormData body
    forms.push(init?.body as FormData);

    return status === 200
      ? Response.json({ text: "Is there an E?" })
      : Response.json({ error: "asr-failed" }, { status });
  };

  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(fn, { preconnect: fetch.preconnect }),
  );

  return forms;
};

const renderMic = () => {
  const sent: string[] = [];

  const view = render(
    <MicButton callId="call-1" onText={(text) => sent.push(text)} />,
  );

  return { sent, view };
};

const mic = () => screen.queryByRole("button", { name: "Speak" });

// Starts and stops one recording or recognition
const speak = async () => {
  await act(async () => {
    fireEvent.click(mic()!);
  });

  if (mic()?.getAttribute("aria-pressed") === "true")
    await act(async () => {
      fireEvent.click(mic()!);
    });
};

test("a recording is transcribed by the server and sent as the player's message", async () => {
  canRecord();
  const forms = fakeTranscribe();
  const { sent } = renderMic();

  await act(async () => {
    fireEvent.click(mic()!);
  });

  expect(mic()?.getAttribute("aria-pressed")).toBe("true");

  await act(async () => {
    fireEvent.click(mic()!);
  });

  expect(forms[0]?.get("callId")).toBe("call-1");
  expect(forms[0]?.get("audio")).toBeInstanceOf(Blob);
  expect(sent).toEqual(["Is there an E?"]);
  expect(mic()?.getAttribute("aria-pressed")).toBe("false");
});

test("tells the Call when the mic is recording", async () => {
  canRecord();
  fakeTranscribe();

  const listening: boolean[] = [];

  render(
    <MicButton
      callId="call-1"
      onText={() => {}}
      onListening={(on) => listening.push(on)}
    />,
  );

  await speak();

  expect(listening).toEqual([false, true, false]);
});

test("an ASR failure switches the rest of the Call to Web Speech", async () => {
  canRecord();
  canRecognise();
  const forms = fakeTranscribe(503);
  const { sent } = renderMic();

  await speak();
  await speak();

  expect(forms).toHaveLength(1);
  expect(sent).toEqual(["Is it a dog?"]);
});

test("a recording that couldn't be transcribed asks the player to say it again", async () => {
  canRecord();
  canRecognise();
  fakeTranscribe(503);

  const missed: boolean[] = [];

  render(
    <MicButton
      callId="call-1"
      onText={() => {}}
      onMissed={() => missed.push(true)}
    />,
  );

  await speak();

  expect(missed).toEqual([true]);
});

test("the mic is hidden once Fish ASR fails without Web Speech", async () => {
  canRecord();
  fakeTranscribe(503);
  const { sent } = renderMic();

  await speak();

  expect(mic()).toBeNull();
  expect(sent).toEqual([]);
});

test("Web Speech is used when the browser cannot record", async () => {
  canRecognise();
  const forms = fakeTranscribe();
  const { sent } = renderMic();

  await speak();

  expect(forms).toEqual([]);
  expect(sent).toEqual(["Is it a dog?"]);
});

test("the mic is hidden when the browser can neither record nor recognise speech", () => {
  renderMic();

  expect(mic()).toBeNull();
});

test("ending the Call mid-recording turns the mic off and sends nothing", async () => {
  canRecord();
  const forms = fakeTranscribe();
  const { sent, view } = renderMic();

  await act(async () => {
    fireEvent.click(mic()!);
  });

  view.unmount();

  expect(FakeRecorder.stopped).toBe(1);
  expect(forms).toEqual([]);
  expect(sent).toEqual([]);
});
