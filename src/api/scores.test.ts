import { expect, test } from "bun:test";

import { PLAYERS_PATH, SCORES_PATH } from "@/lib/scoresApi";

import { type CallStorage, memoryCallStorage } from "./friend";
import type { VerifyToken } from "./playerToken";
import {
  BAD_TOKENS_PER_IP,
  CLAIMS_PER_ACCOUNT,
  memoryScoreStorage,
  NAME_CHECKS_PER_IP,
  SAVES_PER_ACCOUNT,
  scoresHandler,
} from "./scores";

const fakeVerify: VerifyToken = async (token) =>
  token.startsWith("token-") ? token.slice("token-".length) : undefined;

const countersOf = ({ hit, release }: CallStorage) => ({ hit, release });

const handlerWith = (players: Parameters<typeof memoryScoreStorage>[0]) =>
  scoresHandler({
    storage: memoryScoreStorage(players),
    ...countersOf(memoryCallStorage()),
    verify: fakeVerify,
    clientIpHeader: "x-forwarded-for",
  });

const getScores = (players: Parameters<typeof memoryScoreStorage>[0]) =>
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

test("an account without a Player Name is left off the Leaderboard", async () => {
  const res = await getScores({
    a: { name: "", score: 90 },
    b: { name: "Bob", score: 40 },
  });

  expect(await res.json()).toEqual({ scores: [{ name: "Bob", score: 40 }] });
});

test("the Leaderboard stops at the top 10", async () => {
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

const checkName = (
  name: string,
  handler = handlerWith({ a: { name: "Mat", score: 10 } }),
  token?: string,
) =>
  handler[`${PLAYERS_PATH}/:name`].GET(
    Object.assign(
      new Request(
        `http://localhost${PLAYERS_PATH}/${encodeURIComponent(name)}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : {},
      ),
      { params: { name } },
    ),
  );

const signedInCheck = async (name: string, token: string) =>
  (await checkName(name, undefined, token)).json();

test("a name nobody has claimed is free", async () => {
  const res = await checkName("Ann_9-x");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "free" });
});

test("a claimed name is taken in any letter case", async () => {
  expect(await (await checkName("mAT")).json()).toEqual({ status: "taken" });
});

test("a signed-in player's own name is yours, in any letter case", async () => {
  expect(await signedInCheck("mat", "token-a")).toEqual({ status: "yours" });
});

test("someone else's name is taken for a signed-in player", async () => {
  expect(await signedInCheck("Mat", "token-b")).toEqual({ status: "taken" });
});

test("a free name is free for a signed-in player", async () => {
  expect(await signedInCheck("Ann", "token-a")).toEqual({ status: "free" });
});

test("an invalid token is treated as a guest", async () => {
  expect(await signedInCheck("Mat", "forged")).toEqual({ status: "taken" });
});

test.each(["ab", "a".repeat(17), "bad name", "émile"])(
  "the name %p breaks the naming rule and is rejected",
  async (name) => {
    expect((await checkName(name)).status).toBe(400);
  },
);

test("name checks are rate-limited per client", async () => {
  const handler = handlerWith({});
  const statuses: number[] = [];

  for (let i = 0; i <= NAME_CHECKS_PER_IP; i++)
    statuses.push((await checkName("Ann", handler)).status);

  expect(statuses.at(-2)).toBe(200);
  expect(statuses.at(-1)).toBe(429);
});

const requestHeaders = (token: string | undefined, ip: string) => {
  const headers = new Headers({ "x-forwarded-for": ip });

  if (token) headers.set("Authorization", `Bearer ${token}`);

  return headers;
};

const claimName = (
  name: string,
  token: string | undefined,
  handler = handlerWith({ a: { name: "Mat", score: 10 } }),
  ip = "203.0.113.1",
) =>
  handler[PLAYERS_PATH].POST(
    new Request(`http://localhost${PLAYERS_PATH}`, {
      method: "POST",
      headers: requestHeaders(token, ip),
      body: JSON.stringify({ name }),
    }),
  );

test("a free name is claimed for the signed-in player", async () => {
  const handler = handlerWith({});
  const res = await claimName("Ann", "token-b", handler);

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ name: "Ann" });
  expect(await (await checkName("ann", handler, "token-b")).json()).toEqual({
    status: "yours",
  });
  expect(await (await checkName("ann", handler)).json()).toEqual({
    status: "taken",
  });
});

test("claiming a name the player already owns succeeds", async () => {
  const res = await claimName("Mat", "token-a");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ name: "Mat" });
});

test("a name another account owns is a conflict", async () => {
  const handler = handlerWith({ a: { name: "Mat", score: 10 } });
  const res = await claimName("mat", "token-b", handler);

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: "name-taken" });
  expect(await (await checkName("Mat", handler, "token-a")).json()).toEqual({
    status: "yours",
  });
});

test("renaming keeps the Best Score and frees the old name", async () => {
  const handler = handlerWith({ a: { name: "Mat", score: 10 } });
  const res = await claimName("Matty", "token-a", handler);

  expect(res.status).toBe(200);
  expect(await (await handler[SCORES_PATH].GET()).json()).toEqual({
    scores: [{ name: "Matty", score: 10 }],
  });
  expect(await (await checkName("mat", handler, "token-b")).json()).toEqual({
    status: "free",
  });
  expect((await claimName("Mat", "token-b", handler)).status).toBe(200);
});

test.each([
  { label: "no token", token: undefined },
  { label: "a forged token", token: "forged" },
])("a claim with $label is refused", async ({ token }) => {
  expect((await claimName("Ann", token)).status).toBe(401);
});

test("a claim for a name that breaks the naming rule is rejected", async () => {
  expect((await claimName("a b", "token-b")).status).toBe(400);
});

test("forged tokens from one IP are refused before they are checked", async () => {
  let checks = 0;

  const handler = scoresHandler({
    storage: memoryScoreStorage(),
    ...countersOf(memoryCallStorage()),
    verify: async (token) => {
      checks++;

      return fakeVerify(token);
    },
    clientIpHeader: "x-forwarded-for",
  });

  const statuses: number[] = [];

  for (let i = 0; i <= BAD_TOKENS_PER_IP; i++)
    statuses.push((await claimName("Ann", "forged", handler)).status);

  expect(statuses.at(-2)).toBe(401);
  expect(statuses.at(-1)).toBe(429);
  expect(checks).toBe(BAD_TOKENS_PER_IP);
});

test("valid tokens never count towards an IP's forged-token limit", async () => {
  const handler = handlerWith({});
  const statuses: number[] = [];

  for (let i = 0; i <= BAD_TOKENS_PER_IP; i++)
    statuses.push(
      (await claimName(`Player${i}`, `token-account${i}`, handler)).status,
    );

  expect(statuses.every((status) => status === 200)).toBe(true);
});

test("claims are rate-limited per account", async () => {
  const handler = handlerWith({});
  const statuses: number[] = [];

  for (let i = 0; i <= CLAIMS_PER_ACCOUNT; i++)
    statuses.push((await claimName("Ann", "token-b", handler)).status);

  expect(statuses.at(-2)).toBe(200);
  expect(statuses.at(-1)).toBe(429);
});

const saveScore = (
  score: number | string | null | readonly number[],
  token: string | undefined,
  handler = handlerWith({ a: { name: "Mat", score: 50 } }),
  ip = "203.0.113.1",
) =>
  handler[SCORES_PATH].POST(
    new Request(`http://localhost${SCORES_PATH}`, {
      method: "POST",
      headers: requestHeaders(token, ip),
      body: JSON.stringify({ score }),
    }),
  );

test("a higher score becomes the player's Best Score on the Leaderboard", async () => {
  const handler = handlerWith({ a: { name: "Mat", score: 50 } });
  const res = await saveScore(80, "token-a", handler);

  expect(res.status).toBe(204);
  expect(await (await handler[SCORES_PATH].GET()).json()).toEqual({
    scores: [{ name: "Mat", score: 80 }],
  });
});

test("a lower score leaves the Best Score unchanged", async () => {
  const handler = handlerWith({ a: { name: "Mat", score: 50 } });

  expect((await saveScore(20, "token-a", handler)).status).toBe(204);
  expect(await (await handler[SCORES_PATH].GET()).json()).toEqual({
    scores: [{ name: "Mat", score: 50 }],
  });
});

test("a score has no upper cap", async () => {
  const handler = handlerWith({ a: { name: "Mat", score: 50 } });

  await saveScore(9_000_000, "token-a", handler);

  expect(await (await handler[SCORES_PATH].GET()).json()).toEqual({
    scores: [{ name: "Mat", score: 9_000_000 }],
  });
});

test.each([
  { label: "-1", score: -1 },
  { label: "1.5", score: 1.5 },
  { label: "the word ten", score: "ten" },
  { label: "null", score: null },
  { label: "the string 80", score: "80" },
  { label: "the string 1e3", score: "1e3" },
  { label: "the string 0x10", score: "0x10" },
  { label: "the list [5]", score: [5] },
])(
  "a score of $label is not a non-negative integer and is rejected",
  async ({ score }) => {
    expect((await saveScore(score, "token-a")).status).toBe(400);
  },
);

test("an account without a Player Name can't save a score", async () => {
  const handler = handlerWith({ a: { name: "Mat", score: 50 } });
  const res = await saveScore(80, "token-b", handler);

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: "no-name" });
  expect(await (await handler[SCORES_PATH].GET()).json()).toEqual({
    scores: [{ name: "Mat", score: 50 }],
  });
});

test.each([
  { label: "no token", token: undefined },
  { label: "a forged token", token: "forged" },
])("a save with $label is refused", async ({ token }) => {
  expect((await saveScore(80, token)).status).toBe(401);
});

test("saves are rate-limited per account", async () => {
  const handler = handlerWith({ a: { name: "Mat", score: 50 } });
  const statuses: number[] = [];

  for (let i = 0; i <= SAVES_PER_ACCOUNT; i++)
    statuses.push((await saveScore(80, "token-a", handler)).status);

  expect(statuses.at(-2)).toBe(204);
  expect(statuses.at(-1)).toBe(429);
});

test("a game that scored 0 is not recorded", async () => {
  const storage = memoryScoreStorage();
  await storage.claimName("a", "Mat");

  const handler = scoresHandler({
    storage,
    ...countersOf(memoryCallStorage()),
    verify: fakeVerify,
  });

  expect((await saveScore(0, "token-a", handler)).status).toBe(204);
  expect(await (await handler[SCORES_PATH].GET()).json()).toEqual({
    scores: [],
  });
});

const accountLimited = [
  {
    route: "claims",
    max: CLAIMS_PER_ACCOUNT,
    send: (handler: ReturnType<typeof handlerWith>, sub: string, ip: string) =>
      claimName(`Player-${sub}`, `token-${sub}`, handler, ip),
  },
  {
    route: "saves",
    max: SAVES_PER_ACCOUNT,
    send: (handler: ReturnType<typeof handlerWith>, sub: string, ip: string) =>
      saveScore(80, `token-${sub}`, handler, ip),
  },
];

const twoPlayers = {
  a: { name: "Mat", score: 50 },
  b: { name: "Bob", score: 50 },
};

test.each(accountLimited)(
  "$route from two accounts on one IP each get their own limit",
  async ({ max, send }) => {
    const handler = handlerWith(twoPlayers);
    const statuses: number[] = [];

    for (let i = 0; i <= max; i++)
      statuses.push((await send(handler, "a", "203.0.113.1")).status);

    expect(statuses.at(-1)).toBe(429);
    expect((await send(handler, "b", "203.0.113.1")).status).not.toBe(429);
  },
);

test.each(accountLimited)(
  "$route from one account across IPs share one limit",
  async ({ max, send }) => {
    const handler = handlerWith(twoPlayers);

    for (let i = 0; i < max; i++) await send(handler, "a", `203.0.113.${i}`);

    expect((await send(handler, "a", "198.51.100.1")).status).toBe(429);
  },
);
