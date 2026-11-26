/**
 * Server-only environment access. Never import this from a client component:
 * every value here may contain a credential.
 */

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

function url(name: string): string | undefined {
  return optional(name)?.replace(/\/+$/, "");
}

export const serverEnv = {
  appUrl: (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  databaseUrl: optional("DATABASE_URL"),
  auth: {
    url: url("AUTH_URL"),
    publishableKey: optional("AUTH_PUBLISHABLE_KEY"),
    secretKey: optional("AUTH_SECRET_KEY"),
  },
  ai: {
    baseUrl: url("AI_BASE_URL"),
    apiKey: optional("AI_API_KEY"),
    model: optional("AI_DEFAULT_MODEL"),
  },
  composio: {
    apiKey: optional("COMPOSIO_API_KEY"),
    baseUrl: url("COMPOSIO_API_URL") ?? "https://backend.composio.dev/api/v3.1",
  },
  jobs: {
    url: url("JOBS_API_URL"),
    key: optional("JOBS_API_KEY"),
  },
  storage: {
    endpoint: url("S3_ENDPOINT"),
    region: optional("S3_REGION"),
    bucket: optional("S3_BUCKET"),
    accessKeyId: optional("S3_ACCESS_KEY_ID"),
    secretAccessKey: optional("S3_SECRET_ACCESS_KEY"),
  },
  email: {
    apiUrl: url("EMAIL_API_URL"),
    apiKey: optional("EMAIL_API_KEY"),
    from: optional("EMAIL_FROM") ?? "SOCIALIQ <no-reply@socialiq.local>",
  },
  /**
   * Shared secret for our own job endpoints and local media links. The old
   * BETTER_AUTH_SECRET name is still honoured so existing deployments that
   * have not rotated it keep verifying.
   */
  jobSecret: optional("INTERNAL_JOB_SECRET") ?? optional("BETTER_AUTH_SECRET"),
  isProduction: process.env.NODE_ENV === "production",
} as const;

export const isAuthConfigured = Boolean(
  serverEnv.auth.url && serverEnv.auth.publishableKey && serverEnv.auth.secretKey,
);
export const isAiConfigured = Boolean(serverEnv.ai.baseUrl && serverEnv.ai.apiKey);
export const isComposioConfigured = Boolean(serverEnv.composio.apiKey);
export const isJobsConfigured = Boolean(serverEnv.jobs.url && serverEnv.jobs.key);
export const isStorageConfigured = Boolean(
  serverEnv.storage.endpoint &&
    serverEnv.storage.bucket &&
    serverEnv.storage.accessKeyId &&
    serverEnv.storage.secretAccessKey,
);

export function publicConfigStatus() {
  return {
    auth: isAuthConfigured,
    ai: isAiConfigured,
    composio: isComposioConfigured,
    jobs: isJobsConfigured,
    storage: isStorageConfigured,
    email: Boolean(serverEnv.email.apiUrl && serverEnv.email.apiKey),
  };
}
