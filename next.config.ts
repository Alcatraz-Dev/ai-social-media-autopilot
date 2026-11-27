import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep Inngest and OpenTelemetry unbundled so they share one
  // @opentelemetry/api instance; otherwise the provider registered by
  // @inngest/otel is invisible to Inngest's tracing middleware.
  serverExternalPackages: ["inngest", "@inngest/otel", "@opentelemetry/api"],
};

export default nextConfig;
