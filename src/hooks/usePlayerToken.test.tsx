// @vitest-environment happy-dom

import { expect, mock, test } from "bun:test";

import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext, type AuthContextProps } from "react-oidc-context";

import { fakeAuth, testUser } from "@/test-utils";

import { usePlayerToken } from "./usePlayerToken";

type TokenAuth = Pick<AuthContextProps, "user" | "signinSilent">;

const user = (access_token: string, expired: boolean) =>
  testUser(access_token, expired);

const tokenWith = (auth: TokenAuth) =>
  renderHook(() => usePlayerToken(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <AuthContext.Provider value={fakeAuth(auth)}>
        {children}
      </AuthContext.Provider>
    ),
  }).result.current();

test("a guest has no token", async () => {
  expect(await tokenWith({ user: null, signinSilent: mock() })).toBeUndefined();
});

test("a live token is sent as it is", async () => {
  const signinSilent = mock();

  expect(await tokenWith({ user: user("live", false), signinSilent })).toBe(
    "live",
  );
  expect(signinSilent).not.toHaveBeenCalled();
});

test("an expired token is renewed first", async () => {
  const signinSilent = mock(async () => user("renewed", false));

  expect(await tokenWith({ user: user("stale", true), signinSilent })).toBe(
    "renewed",
  );
});

test("a token that can't be renewed leaves the player a guest", async () => {
  const signinSilent = mock(() => Promise.reject(new Error("invalid_grant")));

  expect(
    await tokenWith({ user: user("stale", true), signinSilent }),
  ).toBeUndefined();
});
