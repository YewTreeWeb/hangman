import "./monitoring";

import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AuthProvider } from "react-oidc-context";

import { App } from "./App";
import { zitadelSettings } from "./lib/zitadelSettings";

const zitadel = zitadelSettings({
  BUN_PUBLIC_ZITADEL_ISSUER: process.env.BUN_PUBLIC_ZITADEL_ISSUER,
  BUN_PUBLIC_ZITADEL_CLIENT_ID: process.env.BUN_PUBLIC_ZITADEL_CLIENT_ID,
});

const elem = document.getElementById("root");

if (!elem) throw new Error("The page has no #root element to render into.");

const appRoot = `${window.location.origin}/`;

const app = (
  <StrictMode>
    <AuthProvider
      authority={zitadel.issuer}
      client_id={zitadel.clientId}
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
