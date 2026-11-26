import "server-only";

import { isAuthConfigured, serverEnv } from "@/lib/env";

/**
 * CloudHike Auth is a stateless HTTP API: every call carries the project's
 * publishable key, and sign-in returns a bearer token that we keep in an
 * HTTP-only cookie. There is no local password storage in this app.
 */

export class CloudHikeAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "CloudHikeAuthError";
    this.status = status;
  }
}

export interface CloudHikeUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerified?: boolean;
}

export interface CloudHikeSession {
  token: string;
  user: CloudHikeUser;
}

export function isCloudHikeAuthConfigured(): boolean {
  return isAuthConfigured;
}

function requireAuthConfig() {
  if (!isAuthConfigured) {
    throw new CloudHikeAuthError(
      "Authentication is not configured. Add AUTH_URL, AUTH_PUBLISHABLE_KEY and AUTH_SECRET_KEY.",
      503,
    );
  }
  return {
    url: serverEnv.auth.url!,
    key: serverEnv.auth.publishableKey!,
  };
}

async function authRequest<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const { url, key } = requireAuthConfig();

  let response: Response;
  try {
    response = await fetch(`${url}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new CloudHikeAuthError("Could not reach the authentication service. Try again.", 503);
  }

  const payload = (await response.json().catch(() => null)) as
    | (T & { message?: string })
    | null;

  if (!response.ok) {
    throw new CloudHikeAuthError(
      payload?.message?.trim() || `Authentication failed (${response.status}).`,
      response.status,
    );
  }

  return payload as T;
}

function credentials(payload: { token?: string | null; user?: Partial<CloudHikeUser> } | null) {
  const user = payload?.user;
  if (!user?.id || !user.email) {
    throw new CloudHikeAuthError("The authentication service returned an incomplete account.", 502);
  }
  /**
   * With "Require a verified email" on, CloudHike returns `token: null` at
   * sign-up and sets the token only after the link is opened. That is a
   * pending state, not an error.
   */
  if (!payload?.token) return null;
  return {
    token: payload.token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name?.trim() || user.email.split("@")[0],
      image: user.image ?? null,
      emailVerified: Boolean(user.emailVerified),
    } satisfies CloudHikeUser,
  } satisfies CloudHikeSession;
}

/** Returns null when the account must verify its email before a session exists. */
export async function signUpWithPassword(input: {
  name: string;
  email: string;
  password: string;
}): Promise<CloudHikeSession | null> {
  const payload = await authRequest<{ token?: string | null; user?: Partial<CloudHikeUser> }>(
    "/sign-up/email",
    { method: "POST", body: input },
  );
  return credentials(payload);
}

export async function signInWithPassword(input: {
  email: string;
  password: string;
}): Promise<CloudHikeSession> {
  const payload = await authRequest<{ token?: string | null; user?: Partial<CloudHikeUser> }>(
    "/sign-in/email",
    { method: "POST", body: input },
  );
  const session = credentials(payload);
  if (!session) {
    throw new CloudHikeAuthError("Email not verified.", 403);
  }
  return session;
}

/** Returns null for an expired or revoked token; throws only on provider failure. */
export async function getCloudHikeSession(token: string): Promise<CloudHikeUser | null> {
  const payload = await authRequest<{
    user?: Partial<CloudHikeUser>;
    session?: { user?: Partial<CloudHikeUser> };
  } | null>("/get-session", { token });

  const user = payload?.user ?? payload?.session?.user;
  if (!user?.id || !user.email) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name?.trim() || user.email.split("@")[0],
    image: user.image ?? null,
    emailVerified: Boolean(user.emailVerified),
  };
}

export async function signOutCloudHikeSession(token: string): Promise<void> {
  await authRequest<null>("/sign-out", { method: "POST", token });
}

export async function requestCloudHikePasswordReset(email: string, redirectTo: string) {
  await authRequest<null>("/request-password-reset", {
    method: "POST",
    body: { email, redirectTo },
  });
}

export async function resetCloudHikePassword(token: string, newPassword: string) {
  await authRequest<null>("/reset-password", {
    method: "POST",
    body: { newPassword, token },
  });
}

/** Turns provider errors into copy that belongs in a form, not a stack trace. */
export function authErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof CloudHikeAuthError) {
    if (error.status === 401) return "Email or password is incorrect.";
    if (error.status === 403) {
      return "Verify your email first — the link is in your inbox.";
    }
    if (error.status === 429) return "Too many attempts. Wait a moment and try again.";
    return error.message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
