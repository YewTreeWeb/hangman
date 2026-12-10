import { afterEach, expect, test } from "bun:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { MicButton } from "./micButton";

type FakeResults = { results: { transcript: string }[][] };

// Stands in for Web Speech: hears one phrase once stopped, unless aborted
class FakeRecognition {
  static aborted = 0;
  static heard = " Is it a dog? ";
  // Set to make the next recognition fail the way the browser reports it
  static error = "";
  static startFails = false;
  lang = "";
  onresult: ((event: FakeResults) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;

  start() {
    if (FakeRecognition.startFails) throw new Error("InvalidStateError");
  }

  stop() {
    if (FakeRecognition.error) this.onerror?.({ error: FakeRecognition.error });
    else
      this.onresult?.({ results: [[{ transcript: FakeRecognition.heard }]] });
    this.onend?.();
  }

  abort() {
    FakeRecognition.aborted += 1;
  }
}

const canRecognise = () =>
  Object.defineProperty(window, "SpeechRecognition", {
    value: FakeRecognition,
    configurable: true,
  });

afterEach(() => {
  Reflect.deleteProperty(window, "SpeechRecognition");
  FakeRecognition.aborted = 0;
  FakeRecognition.heard = " Is it a dog? ";
  FakeRecognition.error = "";
  FakeRecognition.startFails = false;
});

const renderMic = () => {
  const sent: string[] = [];
  const listening: boolean[] = [];
  const notices: string[] = [];

  const view = render(
    <MicButton
      onText={(text) => sent.push(text)}
      onListening={(on) => listening.push(on)}
      onNotice={(text) => notices.push(text)}
    />,
  );

  return { listening, sent, notices, view };
};

const mic = () => screen.queryByRole("button", { name: "Speak" });

const click = () =>
  act(async () => {
    fireEvent.click(mic()!);
  });

test("speech heard by the browser is sent as the player's message", async () => {
  canRecognise();
  const { sent } = renderMic();

  await click();

  expect(mic()?.getAttribute("aria-pressed")).toBe("true");

  await click();

  expect(sent).toEqual(["Is it a dog?"]);
  expect(mic()?.getAttribute("aria-pressed")).toBe("false");
});

test("tells the Call when the mic is listening", async () => {
  canRecognise();
  const { listening } = renderMic();

  await click();
  await click();

  expect(listening).toEqual([false, true, false]);
});

test("the mic is hidden when the browser cannot recognise speech", () => {
  renderMic();

  expect(mic()).toBeNull();
});

test("ending the Call mid-sentence turns the mic off and sends nothing", async () => {
  canRecognise();
  const { sent, view } = renderMic();

  await click();
  view.unmount();

  expect(FakeRecognition.aborted).toBe(1);
  expect(sent).toEqual([]);
});

test("a disabled mic can't be pressed", () => {
  canRecognise();
  render(<MicButton onText={() => {}} disabled />);

  expect(mic()?.hasAttribute("disabled")).toBe(true);
});

test("disabling the mic mid-sentence turns it off and sends nothing", async () => {
  canRecognise();
  const sent: string[] = [];
  const onText = (text: string) => sent.push(text);
  const view = render(<MicButton onText={onText} />);

  await click();
  view.rerender(<MicButton onText={onText} disabled />);

  expect(FakeRecognition.aborted).toBe(1);
  expect(mic()?.getAttribute("aria-pressed")).toBe("false");
  expect(sent).toEqual([]);
});

test("speech longer than a message can be is not sent, and says why", async () => {
  canRecognise();
  FakeRecognition.heard = "a".repeat(201);
  const { sent, notices } = renderMic();

  await click();
  await click();

  expect(sent).toEqual([]);
  expect(notices).toEqual([
    "That was over 200 characters. Try a shorter question.",
  ]);
});

test("a blocked microphone says so", async () => {
  canRecognise();
  FakeRecognition.error = "not-allowed";
  const { sent, notices } = renderMic();

  await click();
  await click();

  expect(sent).toEqual([]);
  expect(notices).toEqual([
    "The microphone is blocked. Allow it in your browser, or type instead.",
  ]);
});

test("hearing nothing says so", async () => {
  canRecognise();
  FakeRecognition.error = "no-speech";
  const { notices } = renderMic();

  await click();
  await click();

  expect(notices).toEqual(["Didn't catch that. Try again, or type instead."]);
});

test("a mic that fails to start stops listening and says so", async () => {
  canRecognise();
  FakeRecognition.startFails = true;
  const { notices } = renderMic();

  await click();

  expect(mic()?.getAttribute("aria-pressed")).toBe("false");
  expect(notices).toEqual([
    "Speech input isn't working. Type your question instead.",
  ]);
});

test("the mic looks different while listening, not only by colour", async () => {
  canRecognise();
  renderMic();

  const icon = () => mic()?.querySelector("svg")?.getAttribute("data-icon");

  expect(icon()).toBe("microphone");

  await click();

  expect(icon()).toBe("stop");
  expect(mic()?.className).toContain("motion-safe:animate-pulse");
});
