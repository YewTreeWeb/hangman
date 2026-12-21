import * as Sentry from "@sentry/bun";

const production = Bun.env.NODE_ENV === "production";

Sentry.init({
  dsn: Bun.env.SENTRY_DSN,
  environment: production ? "production" : "development",
  tracesSampleRate: production ? 0.1 : 1,
  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});
