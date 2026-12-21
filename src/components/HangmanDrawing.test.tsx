// @vitest-environment happy-dom

import { expect, test } from "bun:test";

import { render } from "@testing-library/react";

import { HangmanDrawing } from "./HangmanDrawing";

const ids = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-id]")].map((el) =>
    el.getAttribute("data-id"),
  );

test("every drawn part has a unique data-id", () => {
  const { container } = render(
    <HangmanDrawing difficulty="easy" wrongGuesses={11} />,
  );

  const drawn = ids(container);

  expect(drawn).toHaveLength(11);
  expect(new Set(drawn).size).toBe(drawn.length);
});

test("hard mode shows the gallows plus one body part per wrong guess", () => {
  const { container } = render(
    <HangmanDrawing difficulty="hard" wrongGuesses={6} />,
  );

  expect(ids(container).sort()).toEqual(
    [
      "head",
      "body",
      "left-arm",
      "right-arm",
      "left-leg",
      "right-leg",
      "base",
      "pole",
      "top-beam",
      "support-beam",
      "rope",
    ].sort(),
  );
});
