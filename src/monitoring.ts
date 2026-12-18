import * as Sentry from "@sentry/react";
import LogRocket from "logrocket";

const production = process.env.NODE_ENV === "production";

Sentry.init({
  dsn: process.env.BUN_PUBLIC_SENTRY_DSN,
  environment: production ? "production" : "development",
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: production ? 0.1 : 1,
});

const logRocketAppId = process.env.BUN_PUBLIC_LOGROCKET_APP_ID;

if (logRocketAppId && production) {
  LogRocket.init(logRocketAppId, {
    network: {
      requestSanitizer: (request) =>
        request.url.includes("/api/friend/") ? null : request,
    },
  });

  LogRocket.getSessionURL((url) => Sentry.setTag("logrocket", url));
}
