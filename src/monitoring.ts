// Browser error reporting (Sentry) and session recording (LogRocket).
// Imported first by frontend.tsx so both start before the game renders.
import * as Sentry from "@sentry/react";
import LogRocket from "logrocket";

const production = process.env.NODE_ENV === "production";

Sentry.init({
  dsn: process.env.BUN_PUBLIC_SENTRY_DSN,
  environment: production ? "production" : "development",
  integrations: [Sentry.browserTracingIntegration()],
  // Every trace locally, so one shows up when checking the setup
  tracesSampleRate: production ? 0.1 : 1,
});

const logRocketAppId = process.env.BUN_PUBLIC_LOGROCKET_APP_ID;

// Only real players' sessions are recorded
if (logRocketAppId && production) {
  LogRocket.init(logRocketAppId, {
    network: {
      // Friend API requests and replies carry what the player and Friend say
      requestSanitizer: (request) =>
        request.url.includes("/api/friend/") ? null : request,
    },
  });

  // Links each Sentry error to the recording of the session it happened in
  LogRocket.getSessionURL((url) => Sentry.setTag("logrocket", url));
}
