// React entry point, loaded by src/index.html.
import "./monitoring";

import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";

import { App } from "./App";

const elem = document.getElementById("root")!;

const app = (
  <StrictMode>
    <App />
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
