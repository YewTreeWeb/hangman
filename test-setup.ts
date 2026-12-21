import { afterEach, jest } from "bun:test";

afterEach(async () => {
  if (globalThis.document) {
    const { cleanup } = await import("@testing-library/react");

    cleanup();
  }

  if (jest.isFakeTimers()) {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  }
});
