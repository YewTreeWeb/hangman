import { expect, test } from "bun:test";

import { SCORES_PATH } from "@/lib/scoresApi";

import { memoryScoreStore, scoresHandler } from "./scores";

const getScores = (players: Parameters<typeof memoryScoreStore>[0]) =>
  scoresHandler({ store: memoryScoreStore(players) })[SCORES_PATH].GET();

test("the Leaderboard lists Best Scores highest first", async () => {
  const res = await getScores({
    a: { name: "Ann", score: 40 },
    b: { name: "Bob", score: 90 },
    c: { name: "Cat", score: 65 },
  });

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    scores: [
      { name: "Bob", score: 90 },
      { name: "Cat", score: 65 },
      { name: "Ann", score: 40 },
    ],
  });
});

test("the Leaderboard stops at the top 10", async () => {
  // Twelve players scoring 1 to 12
  const players = Object.fromEntries(
    Array.from({ length: 12 }, (_, i) => [
      `sub${i}`,
      { name: `P${i + 1}`, score: i + 1 },
    ]),
  );

  const { scores } = await (await getScores(players)).json();

  expect(scores.map((entry: { score: number }) => entry.score)).toEqual([
    12, 11, 10, 9, 8, 7, 6, 5, 4, 3,
  ]);
});

test("an empty Leaderboard is an empty list", async () => {
  expect(await (await getScores({})).json()).toEqual({ scores: [] });
});
