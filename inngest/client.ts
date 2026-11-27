// Registers the OpenTelemetry provider and patches the AI SDKs. Imported here so
// it runs before the client is constructed, and also from instrumentation.ts so
// Next loads it on startup rather than on the first Inngest request.
import "@inngest/otel/node";
import { Inngest } from "inngest";

export const inngest = new Inngest({
  id: "socialiq",
  // Extracts gen_ai.* attributes (model, tokens) into the run's AI metadata.
  aiMetadata: true,
  /**
   * Local `next dev` talks to `inngest dev`, which does not sign requests. A
   * production signing key in .env would otherwise make every sync/step fail
   * with "Signature validation failed" (400/401). Deployed runs keep cloud mode.
   */
  isDev: process.env.NODE_ENV !== "production",
});
