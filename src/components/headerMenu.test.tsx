import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";

import { fireEvent, render, screen } from "@testing-library/react";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import { SCORES_PATH } from "@/lib/scoresApi";
import { useGameStore, useUserStore } from "@/store/gameStore";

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
  useUserStore.setState({ name: "Mat", score: 120 });
});

afterEach(() => {
  mock.restore();
});

const renderHeader = (isAuthenticated: boolean) => {
  const auth: HeaderAuth & Pick<AuthContextProps, "user"> = {
    isAuthenticated,
    signinRedirect,
    signoutRedirect,
    // SAFETY: the header only reads the user's access token
    user: isAuthenticated
      ? ({ access_token: "player-token" } as AuthContextProps["user"])
      : null,
  };

  return render(
    <AuthContext.Provider
      // SAFETY: the header only reads isAuthenticated, user and the two redirects
      value={auth as AuthContextProps}
    >
      <HeaderMenu />
    </AuthContext.Provider>,
  );
};

test("a guest can sign in from the header once they confirm the game ends", () => {
  renderHeader(false);

  expect(screen.queryByRole("menuitem", { name: "Sign out" })).toBeNull();
  expect(screen.queryByText("Mat")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect(screen.getByText(/your game will end/i)).toBeDefined();
  expect(signinRedirect).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  expect(signinRedirect).toHaveBeenCalledTimes(1);
});

test("a guest who cancels signing in stays in the game", () => {
  renderHeader(false);

  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(signinRedirect).not.toHaveBeenCalled();
  expect(useGameStore.getState().page).toBe("game");
});

test("a signed-in player can sign out and goes back to the home page", () => {
  renderHeader(true);

  expect(screen.queryByRole("menuitem", { name: "Sign in" })).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));

  expect(signoutRedirect).toHaveBeenCalledTimes(1);
  expect(useGameStore.getState().page).toBe("home");
});

test("a signed-in player's claimed Player Name shows next to Sign out", () => {
  useUserStore.setState({ claimedName: "Mat" });
  renderHeader(true);

  expect(screen.getByText("Mat")).toBeDefined();
});

test("a name the account hasn't claimed is not shown", () => {
  useUserStore.setState({ claimedName: "" });
  renderHeader(true);

  expect(screen.queryByText("Mat")).toBeNull();
});

// Answers every save as the scores API does
const serveSaves = () =>
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(async () => new Response(null, { status: 204 }), {
      preconnect: fetch.preconnect,
    }),
  );

const goHome = () => {
  fireEvent.click(screen.getByRole("button", { name: "Home" }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
};

test("going Home saves a signed-in player's score", () => {
  const save = serveSaves();
  renderHeader(true);

  goHome();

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

test("changing difficulty saves a signed-in player's score", () => {
  const save = serveSaves();
  renderHeader(true);

  changeDifficulty();

  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(save.mock.calls[0]?.[1]?.body))).toEqual({
    score: 120,
  });
  expect(useGameStore.getState().difficulty).toBe("hard");
});

test("changing difficulty saves nothing for a guest", () => {
  const save = serveSaves();
  renderHeader(false);

  changeDifficulty();

  expect(save).not.toHaveBeenCalled();
  expect(useGameStore.getState().difficulty).toBe("hard");
});

test("restarting saves a signed-in player's score first", () => {
  const save = serveSaves();
  renderHeader(true);

  fireEvent.click(screen.getByRole("menuitem", { name: "Restart" }));

  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(save.mock.calls[0]?.[1]?.body))).toEqual({
    score: 120,
  });
  expect(useUserStore.getState().score).toBe(0);
});

test("signing out saves the player's score first", () => {
  const save = serveSaves();
  renderHeader(true);

  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));

  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(save.mock.calls[0]?.[1]?.body))).toEqual({
    score: 120,
  });
});

test("going Home saves nothing for a guest", () => {
  const save = serveSaves();
  renderHeader(false);

  goHome();

  expect(save).not.toHaveBeenCalled();
  expect(useGameStore.getState().page).toBe("home");
});
