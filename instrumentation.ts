/**
 * Next runs this once per server instance, before route handlers load, which is
 * the reliable place to install the OpenTelemetry SDK. @inngest/otel patches the
 * AI SDKs at import time, so importing it later (inside a route) can miss the
 * provider and leave extendedTracesMiddleware without anything to extend.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("@inngest/otel/node");
  }
}
