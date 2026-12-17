import { beforeEach, expect, mock, test } from "bun:test";

import { fireEvent, render, screen } from "@testing-library/react";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import { useUserStore } from "@/store/gameStore";

import { AccountBadge } from "./accountBadge";

const signinRedirect = mock(() => Promise.resolve());

const signoutRedirect = mock(() => Promise.resolve());

beforeEach(() => {
  signinRedirect.mockClear();
  signoutRedirect.mockClear();
  useUserStore.setState({ name: "Mat", claimedName: "" });
});

const renderBadge = (isAuthenticated: boolean) => {
  const auth: Pick<
    AuthContextProps,
    "isAuthenticated" | "signinRedirect" | "signoutRedirect"
  > = { isAuthenticated, signinRedirect, signoutRedirect };

  return render(
    <AuthContext.Provider
      // SAFETY: the badge only reads isAuthenticated and the two redirects
      value={auth as AuthContextProps}
    >
      <AccountBadge />
    </AuthContext.Provider>,
  );
};

test("a guest can sign in from the home page without confirming", () => {
  renderBadge(false);

  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect(signinRedirect).toHaveBeenCalledTimes(1);
});

test("a signed-in player sees their claimed Player Name", () => {
  useUserStore.setState({ claimedName: "Mat" });
  renderBadge(true);

  const badge = screen.getByRole("status", { name: "Signed in as Mat" });

  expect(badge.textContent).toContain("Mat");
  expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
});

test("a signed-in player who hasn't claimed a name sees Signed in", () => {
  renderBadge(true);

  const badge = screen.getByRole("status", { name: "Signed in" });

  expect(badge.textContent).toContain("Signed in");
});

test("signing out goes through Zitadel and keeps the Player Name", () => {
  useUserStore.setState({ claimedName: "Mat" });
  renderBadge(true);

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

  expect(signoutRedirect).toHaveBeenCalledTimes(1);
  expect(useUserStore.getState().name).toBe("Mat");
});
