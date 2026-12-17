import { beforeEach, expect, mock, test } from "bun:test";

import { fireEvent, render, screen } from "@testing-library/react";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import { useGameStore } from "@/store/gameStore";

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
});

const renderHeader = (isAuthenticated: boolean) => {
  const auth: HeaderAuth = { isAuthenticated, signinRedirect, signoutRedirect };

  return render(
    <AuthContext.Provider
      // SAFETY: the header only reads isAuthenticated and the two redirects
      value={auth as AuthContextProps}
    >
      <HeaderMenu />
    </AuthContext.Provider>,
  );
};

test("a guest can sign in from the header", () => {
  renderHeader(false);

  expect(screen.queryByRole("menuitem", { name: "Sign out" })).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign in" }));

  expect(signinRedirect).toHaveBeenCalledTimes(1);
});

test("a signed-in player can sign out and goes back to the home page", () => {
  renderHeader(true);

  expect(screen.queryByRole("menuitem", { name: "Sign in" })).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));

  expect(signoutRedirect).toHaveBeenCalledTimes(1);
  expect(useGameStore.getState().page).toBe("home");
});
