// @vitest-environment happy-dom

import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import { SCORES_PATH } from "@/lib/scoresApi";
import { useGameStore, useUserStore } from "@/store/gameStore";
import { fakeAuth, testUser } from "@/test-utils";

import { HeaderMenu } from "./headerMenu";

const signinRedirect = mock(() => Promise.resolve());

const signoutRedirect = mock(() => Promise.resolve());

type HeaderAuth = Pick<
  AuthContextProps,
  "isAuthenticated" | "signinRedirect" | "signoutRedirect"
>;

beforeEach(() => {
  signinRedirect.mockClear();
  signoutRedirect.mockClear();
  useGameStore.setState({ page: "game", difficulty: "easy" });
  useUserStore.setState({ name: "Mat", score: 120, unsaved: false });
});

afterEach(() => {
  mock.restore();
});

const renderHeader = (isAuthenticated: boolean) => {
  const auth: HeaderAuth & Pick<AuthContextProps, "user"> = {
    isAuthenticated,
    signinRedirect,
    signoutRedirect,
    user: isAuthenticated ? testUser("player-token") : null,
  };

  return render(
    <AuthContext.Provider value={fakeAuth(auth)}>
      <HeaderMenu />
    </AuthContext.Provider>,
  );
};

test("a guest can sign in from the header once they confirm the game ends", () => {
  renderHeader(false);

  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  expect(screen.queryByText("Mat")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  const dialog = screen.getByRole("dialog", {
    name: "Sign in and end this game?",
  });

  expect(
    within(dialog).getByText(
      "Signing in ends this game, and its score won't be saved.",
    ),
  ).toBeDefined();
  expect(signinRedirect).not.toHaveBeenCalled();

  fireEvent.click(within(dialog).getByRole("button", { name: "Sign in" }));

  expect(signinRedirect).toHaveBeenCalledTimes(1);
});

test("a guest who cancels signing in stays in the game", () => {
  renderHeader(false);

  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(signinRedirect).not.toHaveBeenCalled();
  expect(useGameStore.getState().page).toBe("game");
});

const signOutAndConfirm = () => {
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

  const dialog = screen.getByRole("dialog", {
    name: "Sign out and end this game?",
  });

  expect(within(dialog).getByText("Your Best Score is saved.")).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: "Sign out" }));
};

test("signing out of an unsaved game says its score won't be saved, and sends no save", async () => {
  useUserStore.setState({ unsaved: true });
  const save = serveSaves();
  renderHeader(true);

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

  const dialog = screen.getByRole("dialog", {
    name: "Sign out and end this game?",
  });

  expect(
    within(dialog).getByText("This game's score won't be saved."),
  ).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: "Sign out" }));

  await settle();
  expect(save).not.toHaveBeenCalled();
  expect(signoutRedirect).toHaveBeenCalledTimes(1);
});

test("a signed-in player can sign out once they confirm and goes back to the home page", async () => {
  renderHeader(true);

  expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
  signOutAndConfirm();

  await settle();
  expect(signoutRedirect).toHaveBeenCalledTimes(1);
  expect(useGameStore.getState().page).toBe("home");
});

test("a signed-in player who cancels signing out stays in the game", () => {
  renderHeader(true);

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(signoutRedirect).not.toHaveBeenCalled();
  expect(useGameStore.getState().page).toBe("game");
});

test("Difficulty is the only menu; the other header controls are plain buttons", () => {
  renderHeader(true);

  const menubar = screen.getByRole("menubar");

  expect(
    within(menubar)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual(["Difficulty"]);

  for (const name of ["Restart", "Home", "Sign out"])
    expect(screen.getByRole("button", { name })).toBeDefined();
});

test("a signed-in player's claimed Player Name is announced as who is signed in", () => {
  useUserStore.setState({ claimedName: "Mat" });
  renderHeader(true);

  expect(
    screen.getByRole("navigation", { name: "Game" }).textContent,
  ).toContain("Signed in as Mat");
});

test("a name the account hasn't claimed is not shown", () => {
  useUserStore.setState({ claimedName: "" });
  renderHeader(true);

  expect(screen.queryByText("Mat")).toBeNull();
});

const serveSaves = () =>
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(async () => new Response(null, { status: 204 }), {
      preconnect: fetch.preconnect,
    }),
  );

const settle = () => act(async () => {});

const goHome = () => {
  fireEvent.click(screen.getByRole("button", { name: "Home" }));

  const dialog = screen.getByRole("dialog", { name: "Leave this game?" });

  expect(within(dialog).getByText("Going home ends this game.")).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: "Go home" }));
};

test("going Home saves a signed-in player's score", async () => {
  const save = serveSaves();
  renderHeader(true);

  goHome();

  await settle();
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]?.[0]).toBe(SCORES_PATH);
  const init = save.mock.calls[0]?.[1];
  expect(new Headers(init?.headers).get("Authorization")).toBe(
    "Bearer player-token",
  );
  expect(JSON.parse(String(init?.body))).toEqual({ score: 120 });
  expect(useGameStore.getState().page).toBe("home");
});

const changeDifficulty = () => {
  fireEvent.pointerDown(screen.getByRole("menuitem", { name: "Difficulty" }), {
    button: 0,
  });
  fireEvent.click(screen.getByRole("menuitem", { name: "easy" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "hard" }));
};

test("changing difficulty saves a signed-in player's score", async () => {
  const save = serveSaves();
  renderHeader(true);

  changeDifficulty();

  await settle();
  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(save.mock.calls[0]?.[1]?.body))).toEqual({
    score: 120,
  });
  expect(useGameStore.getState().difficulty).toBe("hard");
});

test("changing difficulty saves nothing for a guest", async () => {
  const save = serveSaves();
  renderHeader(false);

  changeDifficulty();

  await settle();
  expect(save).not.toHaveBeenCalled();
  expect(useGameStore.getState().difficulty).toBe("hard");
});

test("restarting saves a signed-in player's score first", async () => {
  const save = serveSaves();
  renderHeader(true);

  fireEvent.click(screen.getByRole("button", { name: "Restart" }));

  await settle();
  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(save.mock.calls[0]?.[1]?.body))).toEqual({
    score: 120,
  });
  expect(useUserStore.getState().score).toBe(0);
});

test("signing out saves the player's score first", async () => {
  const save = serveSaves();
  renderHeader(true);

  signOutAndConfirm();

  await settle();
  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(save.mock.calls[0]?.[1]?.body))).toEqual({
    score: 120,
  });
});

test("signing out with an expired token waits for the renewed save before leaving", async () => {
  const save = serveSaves();
  let savesWhenSignedOut = -1;

  const auth: Pick<
    AuthContextProps,
    "isAuthenticated" | "user" | "signinSilent" | "signoutRedirect"
  > = {
    isAuthenticated: true,
    user: testUser("stale-token", true),
    signinSilent: async () => {
      await Promise.resolve();

      return testUser("renewed-token");
    },
    signoutRedirect: async () => {
      savesWhenSignedOut = save.mock.calls.length;
    },
  };

  render(
    <AuthContext.Provider value={fakeAuth(auth)}>
      <HeaderMenu />
    </AuthContext.Provider>,
  );

  signOutAndConfirm();

  await settle();
  expect(savesWhenSignedOut).toBe(1);
  expect(
    new Headers(save.mock.calls[0]?.[1]?.headers).get("Authorization"),
  ).toBe("Bearer renewed-token");
});

test("an expired token is renewed before the score is saved", async () => {
  const save = serveSaves();

  const auth: Pick<
    AuthContextProps,
    "isAuthenticated" | "user" | "signinSilent"
  > = {
    isAuthenticated: true,
    user: testUser("stale-token", true),
    signinSilent: async () => testUser("renewed-token"),
  };

  render(
    <AuthContext.Provider value={fakeAuth(auth)}>
      <HeaderMenu />
    </AuthContext.Provider>,
  );

  goHome();

  await settle();
  expect(save).toHaveBeenCalledTimes(1);
  expect(
    new Headers(save.mock.calls[0]?.[1]?.headers).get("Authorization"),
  ).toBe("Bearer renewed-token");
  expect(JSON.parse(String(save.mock.calls[0]?.[1]?.body))).toEqual({
    score: 120,
  });
});

test("going Home saves nothing for a guest", async () => {
  const save = serveSaves();
  renderHeader(false);

  goHome();

  await settle();
  expect(save).not.toHaveBeenCalled();
  expect(useGameStore.getState().page).toBe("home");
});
