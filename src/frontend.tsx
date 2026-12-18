// React entry point, loaded by src/index.html.
import "./monitoring";

import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AuthProvider } from "react-oidc-context";

import { App } from "./App";

const elem = document.getElementById("root")!;

// Zitadel sends the player back to the app root after sign-in and sign-out (ADR 0003)
const appRoot = `${window.location.origin}/`;

const app = (
  <StrictMode>
    <AuthProvider
      authority={process.env.BUN_PUBLIC_ZITADEL_ISSUER!}
      client_id={process.env.BUN_PUBLIC_ZITADEL_CLIENT_ID!}
      redirect_uri={appRoot}
      post_logout_redirect_uri={appRoot}
      // offline_access gets a refresh token, which signinSilent uses to renew
      // the access token before it expires (usePlayerToken covers a tab
      // that slept past expiry)
      scope="openid offline_access"
      automaticSilentRenew
      // Drops the sign-in code and state from the URL once they are used
      onSigninCallback={() =>
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        )
      }
    >
      <App />
    </AuthProvider>
  </StrictMode>
);

// https://bun.com/docs/bundler/hot-reloading#import-meta-hot-data
type HotData = { root?: Root };

// SAFETY: hot.data is untyped and only this module writes to it, always storing { root }
((import.meta.hot.data as HotData).root ??= createRoot(elem, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
})).render(app);
