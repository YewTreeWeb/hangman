// @vitest-environment happy-dom

import {
  afterEach,
  beforeEach,
  expect,
  jest,
  mock,
  spyOn,
  test,
} from "bun:test";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import type { NameCheckReply } from "@/lib/scoresApi";
import { useGameStore, useUserStore } from "@/store/gameStore";
import { fakeAuth, testUser } from "@/test-utils";

import { HomePage } from "./HomePage";

const signinRedirect = mock(() => Promise.resolve());

beforeEach(() => {
  signinRedirect.mockClear();
  useGameStore.setState({ difficulty: "easy", page: "home" });
  useUserStore.setState({ name: "", claimedName: "", unsaved: false });
});

afterEach(() => {
  mock.restore();
});

const serveNameCheck = (reply: () => Promise<Response>) =>
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(reply, { preconnect: fetch.preconnect }),
  );

const answer = (status: NameCheckReply["status"]) =>
  serveNameCheck(async () => Response.json({ status }));

type GuestAuth = Pick<AuthContextProps, "isAuthenticated" | "signinRedirect">;

const guest: GuestAuth = { isAuthenticated: false, signinRedirect };

type PlayerAuth = Pick<AuthContextProps, "isAuthenticated" | "user"> &
  Partial<Pick<AuthContextProps, "signinSilent">>;

const signedIn: PlayerAuth = {
  isAuthenticated: true,
  user: testUser("player-token"),
};

const renderHome = (auth: GuestAuth | PlayerAuth = guest) =>
  render(
    <AuthContext.Provider value={fakeAuth(auth)}>
      <HomePage />
    </AuthContext.Provider>,
  );

const nameInput = () => screen.getByLabelText("Player name");

const playButton = () => screen.getByRole("button", { name: /Play$/ });

const enterName = (name: string) => {
  fireEvent.change(nameInput(), { target: { value: name } });
  fireEvent.blur(nameInput());
};

test("an empty name asks for one and keeps Play disabled", () => {
  const check = answer("free");
  renderHome();

  expect(screen.getByText("Choose a unique player name.")).toBeDefined();
  expect(playButton().hasAttribute("disabled")).toBe(true);
  expect(check).not.toHaveBeenCalled();
});

test("a name that breaks the naming rule says so and is never checked", () => {
  const check = answer("free");
  renderHome();

  enterName("a b");

  expect(
    screen.getByText("Use 3 to 16 letters, numbers, _ or -."),
  ).toBeDefined();
  expect(playButton().hasAttribute("disabled")).toBe(true);
  expect(useUserStore.getState().name).toBe("");
  expect(check).not.toHaveBeenCalled();
});

test("a spinner shows while the name is being checked", () => {
  serveNameCheck(() => new Promise<Response>(() => {}));
  renderHome();

  enterName("Mat");

  expect(screen.getByRole("status", { name: "Checking name" })).toBeDefined();
});

test("a broken name is not called invalid until typing stops", async () => {
  jest.useFakeTimers();
  answer("free");
  renderHome();

  fireEvent.change(nameInput(), { target: { value: "a" } });

  expect(
    screen.queryByText("Use 3 to 16 letters, numbers, _ or -."),
  ).toBeNull();
  expect(nameInput().getAttribute("aria-invalid")).toBe("false");

  await act(async () => jest.advanceTimersByTime(400));

  expect(
    screen.getByText("Use 3 to 16 letters, numbers, _ or -."),
  ).toBeDefined();
  jest.useRealTimers();
});

test("a name check that fails says the name couldn't be checked", async () => {
  serveNameCheck(async () => new Response("busy", { status: 429 }));
  renderHome();

  enterName("Mat");

  expect(
    await screen.findByText("Couldn't check this name right now."),
  ).toBeDefined();
});

test("a free name says so, enables Play and offers guests sign-in", async () => {
  const check = answer("free");
  renderHome();

  enterName("Mat_1");

  expect(await screen.findByText("Name is free.")).toBeDefined();
  expect(check).toHaveBeenCalledWith("/api/players/Mat_1", expect.anything());
  expect(playButton().hasAttribute("disabled")).toBe(false);
  expect(useUserStore.getState().name).toBe("Mat_1");

  fireEvent.click(
    screen.getByRole("button", {
      name: "Sign in to save your Best Score and appear on the Leaderboard.",
    }),
  );
  expect(signinRedirect).toHaveBeenCalledTimes(1);
});

test("a signed-in player's own name gets a welcome back", async () => {
  const check = answer("yours");
  renderHome(signedIn);

  enterName("Mat");

  expect(await screen.findByText("Welcome back.")).toBeDefined();
  expect(playButton().hasAttribute("disabled")).toBe(false);
  expect(check).toHaveBeenCalledWith(
    "/api/players/Mat",
    expect.objectContaining({
      headers: { Authorization: "Bearer player-token" },
    }),
  );
});

test("an expired token is renewed before the name check", async () => {
  const check = answer("yours");

  renderHome({
    isAuthenticated: true,
    user: testUser("stale", true),
    signinSilent: async () => testUser("renewed"),
  });

  enterName("Mat");

  await screen.findByText("Welcome back.");
  expect(check).toHaveBeenCalledWith(
    "/api/players/Mat",
    expect.objectContaining({ headers: { Authorization: "Bearer renewed" } }),
  );
});

test("a free name tells a signed-in player their scores are saved", async () => {
  answer("free");
  renderHome(signedIn);

  enterName("Mat_1");

  expect(
    await screen.findByText("Your scores will be saved under this name."),
  ).toBeDefined();
});

test("a guest's name check sends no token", async () => {
  const check = answer("free");
  renderHome();

  enterName("Mat_1");

  await screen.findByText("Name is free.");
  expect(check).toHaveBeenCalledWith(
    "/api/players/Mat_1",
    expect.objectContaining({ headers: {} }),
  );
});

test("a taken name asks for another", async () => {
  answer("taken");
  renderHome();

  enterName("Mat");

  expect(
    await screen.findByText("Player name taken. Choose another."),
  ).toBeDefined();
  expect(nameInput().getAttribute("aria-invalid")).toBe("true");
});

test("the check waits for typing to stop, then runs once", async () => {
  jest.useFakeTimers();
  const check = answer("free");
  renderHome();

  for (const name of ["Mat", "Matt", "Matty"])
    fireEvent.change(nameInput(), { target: { value: name } });

  expect(check).not.toHaveBeenCalled();

  await act(async () => jest.advanceTimersByTime(400));

  expect(check).toHaveBeenCalledTimes(1);
  expect(check).toHaveBeenCalledWith("/api/players/Matty", expect.anything());
});

const answerWithClaim = (
  status: NameCheckReply["status"],
  claimStatus: number,
) =>
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (_input: RequestInfo | URL, init?: RequestInit) =>
        init?.method === "POST"
          ? Response.json({}, { status: claimStatus })
          : Response.json({ status }),
      { preconnect: fetch.preconnect },
    ),
  );

const pressPlay = async (name: string) => {
  enterName(name);
  await screen.findByText(
    /^(Name is free\.|Your scores will be saved under this name\.)$/,
  );
  await act(async () => fireEvent.click(playButton()));
};

test("Play claims a signed-in player's name, then starts the game", async () => {
  const requests = answerWithClaim("free", 200);
  renderHome(signedIn);

  await pressPlay("Mat_1");

  expect(requests).toHaveBeenCalledWith(
    "/api/players",
    expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        Authorization: "Bearer player-token",
      }),
      body: JSON.stringify({ name: "Mat_1" }),
      signal: expect.any(AbortSignal),
    }),
  );
  expect(useGameStore.getState().page).toBe("game");
  expect(useUserStore.getState().claimedName).toBe("Mat_1");
  expect(useUserStore.getState().unsaved).toBe(false);
});

test("Enter in the name field presses Play", async () => {
  answerWithClaim("free", 200);
  renderHome();

  enterName("Mat_1");
  await screen.findByText("Name is free.");
  await act(async () => fireEvent.submit(nameInput()));

  expect(useGameStore.getState().page).toBe("game");
});

test("Play is busy while the claim runs and sends it only once", async () => {
  const requests = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (_input: RequestInfo | URL, init?: RequestInit) =>
        init?.method === "POST"
          ? new Promise<Response>(() => {})
          : Response.json({ status: "free" }),
      { preconnect: fetch.preconnect },
    ),
  );

  renderHome(signedIn);

  await pressPlay("Mat_1");
  await act(async () => fireEvent.click(playButton()));

  expect(playButton().hasAttribute("disabled")).toBe(true);
  expect(playButton().getAttribute("aria-busy")).toBe("true");
  expect(screen.getByRole("status", { name: "Starting game" })).toBeDefined();
  expect(
    requests.mock.calls.filter(([, init]) => init?.method === "POST"),
  ).toHaveLength(1);
});

test("a name someone else claimed first is taken and the game does not start", async () => {
  answerWithClaim("free", 409);
  renderHome(signedIn);

  await pressPlay("Mat");

  expect(
    await screen.findByText("Player name taken. Choose another."),
  ).toBeDefined();
  expect(document.activeElement).toBe(nameInput());
  expect(playButton().getAttribute("aria-busy")).toBe("false");
  expect(useGameStore.getState().page).toBe("home");
});

test("a claim that fails for another reason starts the game unsaved", async () => {
  answerWithClaim("free", 503);
  renderHome(signedIn);

  await pressPlay("Mat");

  expect(useGameStore.getState().page).toBe("game");
  expect(useUserStore.getState().unsaved).toBe(true);
  expect(useUserStore.getState().claimedName).toBe("");
});

test("a player whose expired token can't be renewed plays as a guest", async () => {
  const requests = answerWithClaim("free", 200);

  renderHome({
    isAuthenticated: true,
    user: testUser("stale", true),
    signinSilent: () => Promise.reject(new Error("invalid_grant")),
  });

  await pressPlay("Mat_1");

  expect(requests).not.toHaveBeenCalledWith("/api/players", expect.anything());
  expect(useGameStore.getState().page).toBe("game");
  expect(useUserStore.getState().claimedName).toBe("");
});

test("a guest's Play starts the game without a claim", async () => {
  const requests = answerWithClaim("free", 500);
  useUserStore.setState({ unsaved: true });
  renderHome();

  await pressPlay("Mat_1");

  expect(requests).not.toHaveBeenCalledWith("/api/players", expect.anything());
  expect(useGameStore.getState().page).toBe("game");
  expect(useUserStore.getState().unsaved).toBe(false);
});

test("the chosen difficulty and category are pressed", () => {
  answer("free");
  renderHome();

  fireEvent.click(screen.getByRole("button", { name: "Animals" }));

  expect(
    screen.getByRole("button", { name: "Animals", pressed: true }),
  ).toBeDefined();
  expect(
    screen.getByRole("button", { name: "Random", pressed: false }),
  ).toBeDefined();
  expect(
    screen.getByRole("button", { name: /^easy/, pressed: true }),
  ).toBeDefined();
});

test("a stored name is back in the field after the sign-in redirect", async () => {
  answer("free");
  useUserStore.setState({ name: "Mat" });
  renderHome();

  expect(nameInput().getAttribute("value")).toBe("Mat");
  expect(await screen.findByText("Name is free.")).toBeDefined();
});
