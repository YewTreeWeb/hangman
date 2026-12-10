import { afterEach, describe, expect, jest, mock, spyOn, test } from "bun:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { useGuess } from "@/hooks/useGuess";
import { useGameStore } from "@/store/gameStore";
import type { Call, CallLine } from "@/types/game-types";

import {
  BombDialog,
  CallDialog,
  FailedPowerDialog,
  NoAnswerDialog,
  RevealDialog,
  RevivalDialog,
  RoundLostDialog,
  RoundWonDialog,
  ShieldDialog,
} from "./gameDialogs";

test("lost dialog shows the word and the loading spinner", () => {
  render(
    <RoundLostDialog open word="cat" dead={false} shielded={false} loading />,
  );

  expect(screen.getByText("Hanged!")).toBeDefined();
  expect(screen.getByText("cat")).toBeDefined();
  expect(screen.getByText("... Loading next word")).toBeDefined();
});

test("a shield saves the player", () => {
  render(
    <RoundLostDialog open word="cat" dead={false} shielded loading={false} />,
  );

  expect(screen.getByText("Shield Activated")).toBeDefined();
  expect(screen.getByText("You were saved!")).toBeDefined();
});

test("dying offers the main menu", () => {
  render(<RoundLostDialog open word="cat" dead shielded={false} loading />);

  expect(
    screen.getByText("You have died! Better luck next time."),
  ).toBeDefined();
  expect(screen.getByRole("button", { name: "Main Menu" })).toBeDefined();
  expect(screen.queryByText("... Loading next word")).toBeNull();
});

test("a bomb loss shows Game Over with the main menu", () => {
  render(
    <RoundLostDialog open word="cat" dead bombed shielded={false} loading />,
  );

  expect(screen.getByText("Game Over")).toBeDefined();
  expect(screen.queryByText("Hanged!")).toBeNull();
  expect(
    screen.getByText("The bomb went off. Better luck next time."),
  ).toBeDefined();
  expect(screen.getByRole("button", { name: "Main Menu" })).toBeDefined();
});

test("won dialog shows the points earned", () => {
  render(<RoundWonDialog open earned={120} loading={false} />);

  expect(screen.getByText("You earned 120 points.")).toBeDefined();
});

test("reveal lists hidden positions with ordinals", () => {
  const revealed: string[] = [];

  render(
    <RevealDialog
      open
      word="cats"
      guessedLetters={["c"]}
      onReveal={(letter) => revealed.push(letter)}
      onCancel={() => {}}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "3rd" }));

  expect(screen.getByRole("button", { name: "2nd" })).toBeDefined();
  expect(screen.queryByRole("button", { name: "1st" })).toBeNull();
  expect(revealed).toEqual(["t"]);
});

test("failed power dialog explains poisoning", () => {
  let closed = false;

  render(<FailedPowerDialog open poisoned onClose={() => (closed = true)} />);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  expect(screen.getByText("Oh no! You've been poisoned!")).toBeDefined();
  expect(closed).toBe(true);
});

test("failed power dialog without poison", () => {
  render(<FailedPowerDialog open poisoned={false} onClose={() => {}} />);

  expect(screen.getByText("Oh no! Your power failed")).toBeDefined();
});

test("revival restores the confirmed power", () => {
  const restored: string[] = [];

  render(
    <RevivalDialog
      open
      usedPowers={["Clue", "Skip"]}
      onRestore={(power) => restored.push(power)}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Skip" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Clue" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

  expect(restored).toEqual(["Clue"]);
});

test("shield dialog", () => {
  render(<ShieldDialog open />);

  expect(screen.getByText("Shield Activated")).toBeDefined();
});

test("No Answer tells the player the Power wasn't used", () => {
  render(<NoAnswerDialog open onClose={() => {}} />);

  expect(screen.getByText("No Answer")).toBeDefined();
  expect(screen.getByText(/Phone a Friend is still yours/)).toBeDefined();
});

test("Escape closes No Answer", () => {
  let closed = false;

  render(<NoAnswerDialog open onClose={() => (closed = true)} />);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

  expect(closed).toBe(true);
});

describe("bomb dialog", () => {
  afterEach(() => {
    mock.restore();
    jest.useRealTimers();
  });

  const press = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));

  const renderBomb = (superShield: boolean, results: boolean[] = []) =>
    render(
      <BombDialog
        open
        superShield={superShield}
        onCancel={() => results.push(false)}
        onDetonate={(won) => results.push(won)}
      />,
    );

  const countDown = () => {
    for (let tick = 0; tick < 3; tick++)
      act(() => jest.advanceTimersByTime(1000));
  };

  test("explains both outcomes side by side", () => {
    renderBomb(false);

    expect(screen.getByText(/50\/50 chance/)).toBeDefined();
    expect(screen.getByText("If you win")).toBeDefined();
    expect(screen.getByText("If you lose")).toBeDefined();
    expect(screen.getByText("Only a super shield can save you.")).toBeDefined();
  });

  test("cancel reports back without counting down", () => {
    let cancelled = false;

    render(
      <BombDialog
        open
        superShield={false}
        onCancel={() => (cancelled = true)}
        onDetonate={() => {}}
      />,
    );
    press("Cancel");

    expect(cancelled).toBe(true);
  });

  test("accepting counts down 3, 2, 1 then explodes", () => {
    jest.useFakeTimers();
    spyOn(Math, "random").mockReturnValue(0.2);
    const results: boolean[] = [];

    renderBomb(false, results);
    press("Accept");

    expect(screen.getByText("3...")).toBeDefined();
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText("2...")).toBeDefined();
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText("1...")).toBeDefined();
    act(() => jest.advanceTimersByTime(1000));

    expect(screen.getByText("Boom! You won")).toBeDefined();
    expect(results).toEqual([]);

    press("Continue");
    expect(results).toEqual([true]);
  });

  test("a high roll loses and ends the game", () => {
    jest.useFakeTimers();
    spyOn(Math, "random").mockReturnValue(0.7);
    const results: boolean[] = [];

    renderBomb(false, results);
    press("Accept");
    countDown();

    expect(screen.getByText("Boom! You lost")).toBeDefined();
    expect(screen.getByText("The blast caught you. Game over.")).toBeDefined();
    press("Continue");
    expect(results).toEqual([false]);
  });

  test("a super shield survives a lost bomb", () => {
    jest.useFakeTimers();
    spyOn(Math, "random").mockReturnValue(0.7);

    renderBomb(true);
    press("Accept");
    countDown();

    expect(
      screen.getByText("Your super shield saved you from the blast."),
    ).toBeDefined();
  });
});

describe("call dialog", () => {
  const said: CallLine[] = [
    { from: "friend", text: "Hiya!" },
    { from: "player", text: "Does it bark?" },
  ];

  const renderCall = (overrides: Partial<Call> = {}) => {
    const sent: string[] = [];
    const hungUp: boolean[] = [];

    const view = render(
      <CallDialog
        call={{
          open: true,
          friend: "Ellie",
          callId: "call-1",
          transcript: said,
          send: async (text) => {
            sent.push(text);

            return true;
          },
          hangUp: () => hungUp.push(true),
          setRecording: () => {},
          notice: () => {},
          ended: false,
          messagesLeft: 9,
          waiting: false,
          ...overrides,
        }}
      />,
    );

    return { sent, hungUp, view };
  };

  const messageBox = () =>
    screen.getByRole<HTMLInputElement>("textbox", { name: "Message" });

  test("shows the Friend's name and the transcript", () => {
    renderCall();

    expect(screen.getByText("Ellie")).toBeDefined();
    expect(screen.getByText("Hiya!")).toBeDefined();
    expect(screen.getByText("Does it bark?")).toBeDefined();
  });

  test("sends the typed message and clears the box", () => {
    const { sent } = renderCall();

    fireEvent.change(messageBox(), { target: { value: "Is it a cat?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(sent).toEqual(["Is it a cat?"]);
    expect(messageBox().value).toBe("");
  });

  test("a message that was lost goes back in the box to send again", async () => {
    renderCall({ send: async () => false });

    fireEvent.change(messageBox(), { target: { value: "Is it a cat?" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    });

    expect(messageBox().value).toBe("Is it a cat?");
  });

  test("a lost message doesn't overwrite what the player typed since", async () => {
    let lost = (_delivered: boolean) => {};

    renderCall({
      send: () =>
        new Promise((resolve) => {
          lost = resolve;
        }),
    });

    fireEvent.change(messageBox(), { target: { value: "Is it a cat?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.change(messageBox(), { target: { value: "Or a dog?" } });
    await act(async () => lost(false));

    expect(messageBox().value).toBe("Or a dog?");
  });

  test("Escape hangs up", () => {
    const { hungUp } = renderCall();

    fireEvent.keyDown(messageBox(), { key: "Escape" });

    expect(hungUp).toEqual([true]);
  });

  test("the message box says what to type", () => {
    renderCall();

    expect(messageBox().placeholder).toBe("Ask about the word");
  });

  test("says how many messages are left", () => {
    renderCall();

    expect(screen.getByText("9 messages left")).toBeDefined();
  });

  test("says when only one message is left", () => {
    renderCall({ messagesLeft: 1 });

    expect(screen.getByText("1 message left")).toBeDefined();
  });

  test("the transcript scrolls to the newest line", () => {
    const scrolled: string[] = [];

    spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(function (
      this: HTMLElement,
    ) {
      scrolled.push(this.textContent ?? "");
    });

    renderCall();

    expect(scrolled.at(-1)).toBe("Does it bark?");
  });

  test("does not send a blank message", () => {
    const { sent } = renderCall();

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(sent).toEqual([]);
  });

  test("hang up ends the Call", () => {
    const { hungUp } = renderCall();

    fireEvent.click(screen.getByRole("button", { name: "Hang up" }));

    expect(hungUp).toEqual([true]);
  });

  test("sends what the player says into the mic", async () => {
    // A Web Speech stand-in that hears one phrase as soon as it starts
    class FakeRecognition {
      onresult:
        ((event: { results: { transcript: string }[][] }) => void) | null =
        null;
      onend: (() => void) | null = null;
      start() {
        this.onresult?.({ results: [[{ transcript: "Is it a cat?" }]] });
        this.onend?.();
      }
      abort() {}
    }

    Object.defineProperty(window, "SpeechRecognition", {
      value: FakeRecognition,
      configurable: true,
    });

    const { sent } = renderCall();

    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    Reflect.deleteProperty(window, "SpeechRecognition");

    expect(sent).toEqual(["Is it a cat?"]);
  });

  test("the player can't send anything once the Friend has hung up", () => {
    Object.defineProperty(window, "SpeechRecognition", {
      value: class {},
      configurable: true,
    });

    renderCall({ ended: true });
    Reflect.deleteProperty(window, "SpeechRecognition");

    expect(messageBox().disabled).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: "Speak" })).toBeNull();
  });

  test("while the Friend thinks, says so and won't take another message", () => {
    Object.defineProperty(window, "SpeechRecognition", {
      value: class {},
      configurable: true,
    });

    renderCall({ waiting: true });
    Reflect.deleteProperty(window, "SpeechRecognition");

    expect(screen.getByRole("status").textContent).toBe("Ellie is typing…");
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Speak" }).disabled,
    ).toBe(true);
    expect(messageBox().disabled).toBe(false);
  });

  test("the thinking notice is gone once the Friend replies", () => {
    renderCall();

    expect(screen.getByRole("status").textContent).toBe("");
  });

  test("shows a Connection lost notice in the transcript", () => {
    renderCall({
      transcript: [
        ...said,
        { from: "notice", text: "Connection lost. Try sending that again." },
      ],
    });

    expect(
      screen.getByText("Connection lost. Try sending that again."),
    ).toBeDefined();
  });

  test("shows ringing until the Friend answers", () => {
    renderCall({ friend: "", callId: "", transcript: [] });

    expect(screen.getByText("Ringing…")).toBeDefined();
    expect(messageBox().disabled).toBe(true);
  });

  test("typing a message doesn't guess letters in the game", () => {
    useGameStore.setState({
      round: {
        ...useGameStore.getState().round,
        word: "cat",
        guessedLetters: [],
        status: "in-progress",
      },
    });

    const GameKeyboard = () => {
      useGuess("easy", [], { shield: false, superShield: false });

      return null;
    };

    render(<GameKeyboard />);
    renderCall();

    let typed = false;
    act(() => {
      typed = fireEvent.keyPress(messageBox(), { key: "c", charCode: 99 });
    });

    expect(typed).toBe(true);
    expect(useGameStore.getState().round.guessedLetters).toEqual([]);
  });
});
