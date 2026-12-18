import { afterEach, expect, mock, spyOn, test } from "bun:test";

import { fireEvent, render, screen } from "@testing-library/react";

import { Leaderboard } from "./leaderboard";

afterEach(() => {
  mock.restore();
});

// Answers GET /api/scores with this reply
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

  const rows = await screen.findAllByRole("listitem");

  expect(rows.map((row) => row.textContent)).toEqual(["1Bob90", "2Cat65"]);
  expect(scores).toHaveBeenCalledWith("/api/scores", expect.anything());
});

test("an empty Leaderboard says nobody has scored yet", async () => {
  serveScores(async () => Response.json({ scores: [] }));

  openLeaderboard();

  expect(await screen.findByText("No scores yet.")).toBeDefined();
});

test("a Leaderboard that can't load says so", async () => {
  serveScores(async () => new Response("down", { status: 500 }));

  openLeaderboard();

  expect(
    await screen.findByText("The Leaderboard couldn't load. Try again later."),
  ).toBeDefined();
});
