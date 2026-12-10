import { afterEach, expect, test } from "bun:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { MicButton } from "./micButton";

type FakeResults = { results: { transcript: string }[][] };

// Stands in for Web Speech: hears one phrase once stopped, unless aborted
class FakeRecognition {
  static aborted = 0;
  lang = "";
  onresult: ((event: FakeResults) => void) | null = null;
  onend: (() => void) | null = null;

  start() {}

  stop() {
    this.onresult?.({ results: [[{ transcript: " Is it a dog? " }]] });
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
});

const renderMic = () => {
  const sent: string[] = [];
  const listening: boolean[] = [];

  const view = render(
    <MicButton
      onText={(text) => sent.push(text)}
      onListening={(on) => listening.push(on)}
    />,
  );

  return { listening, sent, view };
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
