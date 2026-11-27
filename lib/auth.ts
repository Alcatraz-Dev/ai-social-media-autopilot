import "server-only";

import { createNeonAuth } from "@neon/auth/next/server";
import { serverEnv } from "@/lib/env";

/**
 * Neon Auth is Managed Better Auth: users, sessions and credentials live in the
 * `neon_auth` schema on this branch, and Neon serves the auth HTTP API. This
 * server instance proxies those calls and caches the session cookie, while the
 * app's own `user` row stays the owner of workspaces, posts and connections.
 *
 * Fallbacks keep module imports build-safe when the branch env is absent; any
 * real call then fails with a clear Neon Auth connection error.
 */
const baseUrl = serverEnv.auth.baseUrl ?? "http://127.0.0.1:1/api/auth";
const cookieSecret =
  serverEnv.auth.cookieSecret ?? "socialiq-development-cookie-secret-change-me";

export const auth = createNeonAuth({
  baseUrl,
  cookies: { secret: cookieSecret },
});
