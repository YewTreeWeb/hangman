import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();

// Imported after the DOM exists; React Testing Library reads document on load
const { cleanup } = await import("@testing-library/react");
const { afterEach, jest } = await import("bun:test");

afterEach(() => {
  cleanup();

  // Bun's fake timers also hold React's scheduler. Switching back to real
  // timers with its work still queued leaves that work stranded, and every
  // later render in the run stalls, so flush it first.
  if (jest.isFakeTimers()) {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  }
});
