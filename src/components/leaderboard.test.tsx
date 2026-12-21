// @vitest-environment happy-dom

import { afterEach, expect, mock, spyOn, test } from "bun:test";

import { fireEvent, render, screen } from "@testing-library/react";

import { Leaderboard } from "./leaderboard";

afterEach(() => {
  mock.restore();
});

const serveScores = (reply: () => Promise<Response>) =>
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(reply, { preconnect: fetch.preconnect }),
  );

const openLeaderboard = () => {
  render(<Leaderboard />);
  fireEvent.click(screen.getByRole("button", { name: /Leaderboard/ }));
};

test("opening the Leaderboard lists rank, Player Name and Best Score, highest first", async () => {
  const scores = serveScores(async () =>
    Response.json({
      scores: [
        { name: "Bob", score: 90 },
        { name: "Cat", score: 65 },
      ],
    }),
  );

  openLeaderboard();

  await screen.findByRole("cell", { name: "Bob" });

  expect(
    screen.getAllByRole("columnheader").map((header) => header.textContent),
  ).toEqual(["Rank", "Name", "Score"]);
  expect(screen.getAllByRole("row").map((row) => row.textContent)).toEqual([
    "RankNameScore",
    "1Bob90",
    "2Cat65",
  ]);
  expect(scores).toHaveBeenCalledWith("/api/scores", expect.anything());
});

test("an empty Leaderboard says nobody has scored yet", async () => {
  serveScores(async () => Response.json({ scores: [] }));

  openLeaderboard();

  expect(
    await screen.findByText(
      "No scores yet. Sign in and finish a game to set the first one.",
    ),
  ).toBeDefined();
});

test("a Leaderboard that can't load says so and loads again on Try again", async () => {
  const scores = serveScores(async () => new Response("down", { status: 500 }));

  openLeaderboard();

  expect(
    await screen.findByText("The Leaderboard couldn't load."),
  ).toBeDefined();

  scores.mockImplementation(
    Object.assign(
      async () => Response.json({ scores: [{ name: "Bob", score: 90 }] }),
      { preconnect: fetch.preconnect },
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(document.activeElement?.getAttribute("aria-live")).toBe("polite");
  expect(await screen.findByRole("cell", { name: "Bob" })).toBeDefined();
});

test("the scores region is busy while loading, with a labelled spinner", () => {
  serveScores(() => new Promise<Response>(() => {}));

  openLeaderboard();

  const spinner = screen.getByRole("status", { name: "Loading scores" });

  expect(spinner.closest("[aria-live]")?.getAttribute("aria-busy")).toBe(
    "true",
  );
});

test("closing the Leaderboard cancels its request", () => {
  const scores = serveScores(() => new Promise<Response>(() => {}));

  openLeaderboard();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  const init = scores.mock.calls[0]?.[1];

  expect(init?.signal?.aborted).toBe(true);
});
