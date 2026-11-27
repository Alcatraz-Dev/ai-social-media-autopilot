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
    /** Managed Neon Auth URL for this branch (includes the /auth path). */
    baseUrl: url("NEON_AUTH_BASE_URL"),
    /** Signs the app's cached session cookie. Generate with `openssl rand -base64 32`. */
    cookieSecret: optional("NEON_AUTH_COOKIE_SECRET"),
    googleId: optional("GOOGLE_CLIENT_ID"),
    googleSecret: optional("GOOGLE_CLIENT_SECRET"),
    githubId: optional("GITHUB_CLIENT_ID"),
    githubSecret: optional("GITHUB_CLIENT_SECRET"),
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
  inngest: {
    eventKey: optional("INNGEST_EVENT_KEY"),
    signingKey: optional("INNGEST_SIGNING_KEY"),
  },
  storage: {
    publicKey: optional("IMAGEKIT_PUBLIC_KEY"),
    privateKey: optional("IMAGEKIT_PRIVATE_KEY"),
    urlEndpoint: url("IMAGEKIT_URL_ENDPOINT"),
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
  serverEnv.auth.baseUrl && serverEnv.auth.cookieSecret,
);
/**
 * Google is enabled on Managed Neon Auth by default (shared development keys).
 * Set the client pair to replace them with your own OAuth app. GitHub needs an
 * app of your own, so it only appears once the pair is set.
 */
export const isGoogleAuthConfigured = true;
export const isGithubAuthConfigured = Boolean(
  serverEnv.auth.githubId && serverEnv.auth.githubSecret,
);
export const isAiConfigured = Boolean(serverEnv.ai.baseUrl && serverEnv.ai.apiKey);
export const isComposioConfigured = Boolean(serverEnv.composio.apiKey);
export const isJobsConfigured = Boolean(serverEnv.jobs.url && serverEnv.jobs.key);
export const isInngestConfigured = Boolean(
  serverEnv.inngest.eventKey && serverEnv.inngest.signingKey,
);
/**
 * A scheduler is anything that fires scheduled posts without the browser open.
 * Inngest is the supported engine; the legacy Jobs integration only counts when
 * Inngest keys are absent.
 */
export const schedulerProvider: "inngest" | "jobs" | "none" = isInngestConfigured
  ? "inngest"
  : isJobsConfigured
    ? "jobs"
    : "none";
export const isSchedulerConfigured = schedulerProvider !== "none";
export const isStorageConfigured = Boolean(
  serverEnv.storage.publicKey &&
    serverEnv.storage.privateKey &&
    serverEnv.storage.urlEndpoint,
);

export function publicConfigStatus() {
  return {
    auth: isAuthConfigured,
    ai: isAiConfigured,
    composio: isComposioConfigured,
    jobs: isJobsConfigured,
    scheduler: isSchedulerConfigured,
    storage: isStorageConfigured,
    email: Boolean(serverEnv.email.apiUrl && serverEnv.email.apiKey),
  };
}
