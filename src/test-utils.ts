import { User, UserManager } from "oidc-client-ts";
import type { AuthContextProps } from "react-oidc-context";

const ISSUER = "https://zitadel.test";
const CLIENT_ID = "hangman-test";
const HOUR_S = 3600;

const manager = new UserManager({
  authority: ISSUER,
  client_id: CLIENT_ID,
  redirect_uri: "http://localhost/",
});

export const testUser = (accessToken: string, expired = false) =>
  new User({
    access_token: accessToken,
    token_type: "Bearer",
    profile: { sub: "sub-test", iss: ISSUER, aud: CLIENT_ID, exp: 0, iat: 0 },
    expires_at: Math.floor(Date.now() / 1000) + (expired ? -HOUR_S : HOUR_S),
  });

export const fakeAuth = (
  overrides: Partial<AuthContextProps> = {},
): AuthContextProps => ({
  user: null,
  isLoading: false,
  isAuthenticated: false,
  settings: manager.settings,
  events: manager.events,
  clearStaleState: async () => {},
  removeUser: async () => {},
  signinPopup: async () => testUser("popup-token"),
  signinSilent: async () => null,
  signinRedirect: async () => {},
  signinResourceOwnerCredentials: async () => testUser("password-token"),
  signoutRedirect: async () => {},
  signoutPopup: async () => {},
  signoutSilent: async () => {},
  querySessionStatus: async () => null,
  revokeTokens: async () => {},
  startSilentRenew: () => {},
  stopSilentRenew: () => {},
  ...overrides,
});
