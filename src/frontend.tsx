import "./monitoring";

import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";

import { App } from "./App";

const elem = document.getElementById("root");

if (!elem) throw new Error("The page has no #root element to render into.");

const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

type HotData = { root?: Root };

const hotData: HotData = import.meta.hot.data;

(hotData.root ??= createRoot(elem, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
})).render(app);
