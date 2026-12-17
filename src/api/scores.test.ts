import { expect, test } from "bun:test";

import { PLAYERS_PATH, SCORES_PATH } from "@/lib/scoresApi";

import { memoryCallStore } from "./friend";
import { memoryScoreStore, NAME_CHECKS_PER_IP, scoresHandler } from "./scores";

const handlerWith = (players: Parameters<typeof memoryScoreStore>[0]) =>
  scoresHandler({
    store: memoryScoreStore(players),
    hit: memoryCallStore().hit,
  });

const getScores = (players: Parameters<typeof memoryScoreStore>[0]) =>
  handlerWith(players)[SCORES_PATH].GET();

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

// Asks whether a Player Name is free, as Bun's router would pass it
const checkName = (
  name: string,
  handler = handlerWith({ a: { name: "Mat", score: 10 } }),
) =>
  handler[`${PLAYERS_PATH}/:name`].GET(
    Object.assign(
      new Request(
        `http://localhost${PLAYERS_PATH}/${encodeURIComponent(name)}`,
      ),
      { params: { name } },
    ),
  );

test("a name nobody has claimed is free", async () => {
  const res = await checkName("Ann_9-x");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "free" });
});

test("a claimed name is taken in any letter case", async () => {
  expect(await (await checkName("mAT")).json()).toEqual({ status: "taken" });
});

test("a name that breaks the naming rule is rejected", async () => {
  for (const name of ["ab", "a".repeat(17), "bad name", "émile"])
    expect((await checkName(name)).status).toBe(400);
});

test("name checks are rate-limited per client", async () => {
  const handler = handlerWith({});
  const statuses: number[] = [];

  for (let i = 0; i <= NAME_CHECKS_PER_IP; i++)
    statuses.push((await checkName("Ann", handler)).status);

  expect(statuses.at(-2)).toBe(200);
  expect(statuses.at(-1)).toBe(429);
});
