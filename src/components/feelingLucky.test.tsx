// @vitest-environment happy-dom

import { beforeEach, expect, jest, test } from "bun:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { useUserStore } from "@/store/gameStore";
import type { PowerTypes } from "@/types/game-types";

import { FeelingLucky } from "./feelingLucky";

const zap: PowerTypes = {
  name: "Super Zap",
  description: "",
  Icon: () => null,
  active: true,
  onUse: () => {},
};

beforeEach(() => useUserStore.setState({ score: 1000 }));

test("picking on executioner always wins, spends the cost and turns every card over", () => {
  jest.useFakeTimers();
  const won: string[] = [];

  render(
    <FeelingLucky
      difficulty="executioner"
      specialPowers={[zap]}
      rollBlocked={false}
      onWin={(name) => won.push(name)}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Feeling Lucky/ }));
  expect(screen.getByText("Every card holds Super Zap.")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Pick me, card 2" }));
  expect(useUserStore.getState().score).toBe(200);
  expect(won).toEqual(["Super Zap"]);
  expect(screen.getByText("You won Super Zap")).toBeDefined();
  expect(screen.getAllByText("Super Zap", { selector: "button" })).toHaveLength(
    3,
  );

  fireEvent.click(screen.getByRole("button", { name: "Back to the game" }));
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.queryByText("You won Super Zap")).toBeNull();
});

test("a picked card keeps keyboard focus, and reopening deals afresh", () => {
  useUserStore.setState({ score: 2000 });
  render(
    <FeelingLucky
      difficulty="executioner"
      specialPowers={[zap]}
      rollBlocked={false}
      onWin={() => {}}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Feeling Lucky/ }));
  const card = screen.getByRole("button", { name: "Pick me, card 1" });
  card.focus();
  fireEvent.click(card);

  expect(document.activeElement).toBe(card);
  expect(card.getAttribute("aria-current")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "Back to the game" }));
  fireEvent.click(screen.getByRole("button", { name: /Feeling Lucky/ }));

  expect(screen.getByText("Pick a card")).toBeDefined();
});

test("the dialog's X button closes it", () => {
  render(
    <FeelingLucky
      difficulty="easy"
      specialPowers={[zap]}
      rollBlocked={false}
      onWin={() => {}}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Feeling Lucky/ }));
  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  expect(screen.queryByText("Pick a card")).toBeNull();
});

test("a blocked pick explains why and the cards can't be picked", () => {
  render(
    <FeelingLucky
      difficulty="medium"
      specialPowers={[zap]}
      rollBlocked
      onWin={() => {}}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Feeling Lucky/ }));

  expect(screen.getByText(/or nothing at all/)).toBeDefined();
  expect(
    screen.getByText("Use your special power before picking again"),
  ).toBeDefined();
  expect(
    screen
      .getByRole("button", { name: "Pick me, card 1" })
      .hasAttribute("disabled"),
  ).toBe(true);
});

test("too few points disables the dialog trigger", () => {
  useUserStore.setState({ score: 100 });
  render(
    <FeelingLucky
      difficulty="easy"
      specialPowers={[zap]}
      rollBlocked={false}
      onWin={() => {}}
    />,
  );

  expect(
    screen
      .getByRole("button", { name: /Feeling Lucky/ })
      .hasAttribute("disabled"),
  ).toBe(true);
});
