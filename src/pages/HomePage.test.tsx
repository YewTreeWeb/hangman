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

import { HomePage } from "./HomePage";

const signinRedirect = mock(() => Promise.resolve());

beforeEach(() => {
  signinRedirect.mockClear();
  useGameStore.setState({ difficulty: "easy" });
  useUserStore.setState({ name: "" });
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

type PlayerAuth = Pick<AuthContextProps, "isAuthenticated" | "user">;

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

test("a stored name is back in the field after the sign-in redirect", async () => {
  answer("free");
  useUserStore.setState({ name: "Mat" });
  renderHome();

  expect(nameInput().getAttribute("value")).toBe("Mat");
  expect(
    await screen.findByRole("img", { name: "Name is free" }),
  ).toBeDefined();
});
