import "./monitoring";

import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AuthProvider } from "react-oidc-context";

import { App } from "./App";

const elem = document.getElementById("root")!;

const appRoot = `${window.location.origin}/`;

const app = (
  <StrictMode>
    <AuthProvider
      authority={process.env.BUN_PUBLIC_ZITADEL_ISSUER!}
      client_id={process.env.BUN_PUBLIC_ZITADEL_CLIENT_ID!}
      redirect_uri={appRoot}
      post_logout_redirect_uri={appRoot}
      scope="openid offline_access"
      automaticSilentRenew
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

type HotData = { root?: Root };

const hotData: HotData = import.meta.hot.data;

(hotData.root ??= createRoot(elem, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
})).render(app);
