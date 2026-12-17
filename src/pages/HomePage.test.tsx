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
import type { User } from "oidc-client-ts";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import type { NameCheckReply } from "@/lib/scoresApi";
import { useGameStore, useUserStore } from "@/store/gameStore";

import { HomePage } from "./HomePage";

const signinRedirect = mock(() => Promise.resolve());

beforeEach(() => {
  signinRedirect.mockClear();
  useGameStore.setState({ difficulty: "easy", page: "home" });
  useUserStore.setState({ name: "", claimedName: "" });
});

afterEach(() => {
  mock.restore();
});

// Answers every name check with this reply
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
  // SAFETY: the home page only reads the user's access token
  user: { access_token: "player-token" } as AuthContextProps["user"],
};

const renderHome = (auth: GuestAuth | PlayerAuth = guest) =>
  render(
    <AuthContext.Provider
      // SAFETY: the home page only reads isAuthenticated, user and signinRedirect
      value={auth as AuthContextProps}
    >
      <HomePage />
    </AuthContext.Provider>,
  );

const nameInput = () => screen.getByLabelText("Player name");

const playButton = () => screen.getByRole("button", { name: "Play" });

// Types a name, then moves focus on, as tabbing to the difficulty picker does
const enterName = (name: string) => {
  fireEvent.change(nameInput(), { target: { value: name } });
  fireEvent.blur(nameInput());
};

test("an empty name asks for one and keeps Play disabled", () => {
  const check = answer("free");
  renderHome();

  expect(
    screen.getByText("Choose a unique player name for your game."),
  ).toBeDefined();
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

test("a free name gets a tick, enables Play and offers guests sign-in", async () => {
  const check = answer("free");
  renderHome();

  enterName("Mat_1");

  expect(
    await screen.findByRole("img", { name: "Name is free" }),
  ).toBeDefined();
  expect(check).toHaveBeenCalledWith("/api/players/Mat_1", expect.anything());
  expect(playButton().hasAttribute("disabled")).toBe(false);
  expect(useUserStore.getState().name).toBe("Mat_1");

  fireEvent.click(
    screen.getByRole("button", {
      name: "Set up a player account to save your scores and see how you compare with the top scorers",
    }),
  );
  expect(signinRedirect).toHaveBeenCalledTimes(1);
});

test("a signed-in player's own name gets a tick and a welcome back", async () => {
  const check = answer("yours");
  renderHome(signedIn);

  enterName("Mat");

  expect(
    await screen.findByRole("img", { name: "Name is yours" }),
  ).toBeDefined();
  expect(screen.getByText("Welcome back")).toBeDefined();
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
    // SAFETY: the home page only reads the user's access token and expiry
    user: { access_token: "stale", expired: true } as AuthContextProps["user"],
    // SAFETY: the check only reads the renewed user's access token
    signinSilent: async () => ({ access_token: "renewed" }) as User,
  });

  enterName("Mat");

  await screen.findByRole("img", { name: "Name is yours" });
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

  await screen.findByRole("img", { name: "Name is free" });
  expect(check).toHaveBeenCalledWith(
    "/api/players/Mat_1",
    expect.objectContaining({ headers: {} }),
  );
});

test("a taken name gets a cross and asks for another", async () => {
  answer("taken");
  renderHome();

  enterName("Mat");

  expect(
    await screen.findByRole("img", { name: "Name is taken" }),
  ).toBeDefined();
  expect(screen.getByText("Player name taken. Choose another.")).toBeDefined();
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

// Answers name checks with status and claims (POST) with claimStatus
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
  await screen.findByRole("img", { name: /^Name is (free|yours)$/ });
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
    }),
  );
  expect(useGameStore.getState().page).toBe("game");
  expect(useUserStore.getState().claimedName).toBe("Mat_1");
});

test("a name someone else claimed first is taken and the game does not start", async () => {
  answerWithClaim("free", 409);
  renderHome(signedIn);

  await pressPlay("Mat");

  expect(
    await screen.findByRole("img", { name: "Name is taken" }),
  ).toBeDefined();
  expect(screen.getByText("Player name taken. Choose another.")).toBeDefined();
  expect(useGameStore.getState().page).toBe("home");
});

test("a claim that fails for another reason says so and the game does not start", async () => {
  answerWithClaim("free", 500);
  renderHome(signedIn);

  await pressPlay("Mat");

  expect(
    await screen.findByText("Couldn't save your player name. Try again."),
  ).toBeDefined();
  expect(useGameStore.getState().page).toBe("home");
});

test("a player whose expired token can't be renewed plays as a guest", async () => {
  const requests = answerWithClaim("free", 200);

  renderHome({
    isAuthenticated: true,
    // SAFETY: the home page only reads the user's access token and expiry
    user: { access_token: "stale", expired: true } as AuthContextProps["user"],
    signinSilent: () => Promise.reject(new Error("invalid_grant")),
  });

  await pressPlay("Mat_1");

  expect(requests).not.toHaveBeenCalledWith("/api/players", expect.anything());
  expect(useGameStore.getState().page).toBe("game");
  expect(useUserStore.getState().claimedName).toBe("");
});

test("a guest's Play starts the game without a claim", async () => {
  const requests = answerWithClaim("free", 500);
  renderHome();

  await pressPlay("Mat_1");

  expect(requests).not.toHaveBeenCalledWith("/api/players", expect.anything());
  expect(useGameStore.getState().page).toBe("game");
});

test("a stored name is back in the field after the sign-in redirect", async () => {
  answer("free");
  useUserStore.setState({ name: "Mat" });
  renderHome();

  expect(nameInput().getAttribute("value")).toBe("Mat");
  expect(
    await screen.findByRole("img", { name: "Name is free" }),
  ).toBeDefined();
});
