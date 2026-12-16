// Preloaded with `bun --preload` so Sentry starts before any other module
import * as Sentry from "@sentry/bun";

const production = Bun.env.NODE_ENV === "production";

Sentry.init({
  dsn: Bun.env.SENTRY_DSN,
  environment: production ? "production" : "development",
  // Every trace locally, so one shows up when checking the setup
  tracesSampleRate: production ? 0.1 : 1,
  // The server's warnings, such as a missing KEV_API_KEY, become Sentry logs
  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});
