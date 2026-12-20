// Emscripten writes TFLite startup notices to stderr. Next's dev overlay
// treats stderr as a runtime failure. The WASM loader can bind this callback
// during startup or read it at inference time.
const cpuReady = "INFO: Created TensorFlow Lite XNNPACK delegate for CPU.";
let users = 0;
let restore: (() => void) | undefined;

export function withVisionLogs<T>(run: () => T): T {
  if (users++ === 0) {
    const previous = console.error;
    const route = (...args: unknown[]) => {
      if (args.length === 1 && typeof args[0] === "string" && args[0].trim() === cpuReady) {
        console.info(...args);
        return;
      }
      previous.apply(console, args);
    };
    console.error = route;
    restore = () => {
      if (console.error === route) console.error = previous;
    };
  }
  function release() {
    if (--users === 0) {
      restore?.();
      restore = undefined;
    }
  }
  let pending = false;
  try {
    const value = run();
    if (value instanceof Promise) {
      pending = true;
      return value.finally(release) as T;
    }
    return value;
  } finally {
    if (!pending) release();
  }
}
