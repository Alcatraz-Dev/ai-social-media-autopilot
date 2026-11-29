import "server-only";

import { createOAuthState, verifyOAuthState } from "@/lib/oauth-state";

/**
 * Threads API client for the app's own Meta app.
 *
 * Composio cannot complete the Threads token exchange (it returns HTTP 400 for
 * every callback URI it offers, while the same credentials, redirect URI and
 * scopes exchange fine when called directly), so Threads is connected here
 * instead of through the provider. Everything below is the documented Threads
 * API: OAuth code exchange, long-lived tokens, profile lookup and publishing.
 */

// Meta's current authorization reference uses threads.com; threads.net still
// resolves but is no longer the documented host.
const AUTHORIZE_URL = "https://threads.com/oauth/authorize";
const GRAPH_URL = "https://graph.threads.net";
const API_VERSION = "v1.0";

/**
 * Publishing needs exactly these; anything wider has to be reviewed by Meta.
 * `threads_basic` alone is enough for the token exchange, so a connect can
 * succeed before publishing is approved — the permission error below says which
 * one Meta refused.
 */
export const THREADS_SCOPES = ["threads_basic", "threads_content_publish"] as const;

/** Cookie that carries the signed OAuth state from /connect to /callback. */
export const THREADS_STATE_COOKIE = "threads_oauth_state";

export interface ThreadsCredentials {
  clientId: string;
  clientSecret: string;
}

export class ThreadsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ThreadsApiError";
    this.status = status;
  }
}

/**
 * Meta rejects a token exchange for reasons the user can actually act on. They
 * are separated so the connect screen can explain the fix instead of printing
 * the provider's sentence verbatim.
 */
export type ThreadsErrorKind = "permission" | "review" | "expired" | "rate" | "other";

export function classifyThreadsError(message: string): ThreadsErrorKind {
  const text = message.toLowerCase();
  if (/threads_basic|threads_content_publish|permission|scope|not authorized/.test(text)) {
    return "permission";
  }
  if (/app review|submit for review|development mode|not available/.test(text)) return "review";
  if (/expired|invalid.*code|already.*used|code.*used/.test(text)) return "expired";
  if (/rate limit|too many/.test(text)) return "rate";
  return "other";
}

export function threadsCredentials(): ThreadsCredentials | null {
  const clientId = process.env.THREADS_CLIENT_ID?.trim();
  const clientSecret = process.env.THREADS_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/**
 * The redirect URI must match the Meta app's Redirect Callback URL byte for
 * byte, so a deployment can pin it with THREADS_REDIRECT_URI instead of relying
 * on the request host.
 */
export function threadsRedirectUri(origin: string): string {
  const pinned = process.env.THREADS_REDIRECT_URI?.trim();
  return pinned || `${origin.replace(/\/+$/, "")}/api/threads/callback`;
}

export function threadsAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", THREADS_SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", params.state);
  return url.toString();
}

/* ------------------------------------------------------------------ *
 * CSRF state (shared implementation in lib/oauth-state)
 * ------------------------------------------------------------------ */

export function createThreadsState(workspaceId: string): string {
  return createOAuthState("threads", workspaceId);
}

/** Returns the workspace id the state was issued for, or null when it is not ours. */
export function verifyThreadsState(value: string | undefined | null): string | null {
  return verifyOAuthState("threads", value);
}

/* ------------------------------------------------------------------ *
 * Tokens
 * ------------------------------------------------------------------ */

async function readError(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const payload = JSON.parse(text) as {
      error?: { message?: string; error_user_msg?: string };
      error_message?: string;
      message?: string;
    };
    return (
      payload.error?.error_user_msg ??
      payload.error?.message ??
      payload.error_message ??
      payload.message ??
      text.slice(0, 300)
    );
  } catch {
    return text.slice(0, 300) || `HTTP ${response.status}`;
  }
}

/** Authorization code → short-lived user token. Codes are single use. */
export async function exchangeThreadsCode(params: {
  code: string;
  redirectUri: string;
  credentials: ThreadsCredentials;
}): Promise<{ accessToken: string; userId: string }> {
  const body = new URLSearchParams({
    client_id: params.credentials.clientId,
    client_secret: params.credentials.clientSecret,
    grant_type: "authorization_code",
    redirect_uri: params.redirectUri,
    code: params.code,
  });

  const response = await fetch(`${GRAPH_URL}/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new ThreadsApiError(await readError(response), response.status);
  }

  const payload = (await response.json()) as { access_token?: string; user_id?: string | number };
  if (!payload.access_token) {
    throw new ThreadsApiError("Threads did not return an access token.", response.status);
  }
  return { accessToken: payload.access_token, userId: String(payload.user_id ?? "") };
}

/** Short-lived (1 hour) → long-lived (60 days). */
export async function exchangeThreadsLongLived(params: {
  accessToken: string;
  clientSecret: string;
}): Promise<{ accessToken: string; expiresAt: Date }> {
  const url = new URL(`${GRAPH_URL}/access_token`);
  url.searchParams.set("grant_type", "th_exchange_token");
  url.searchParams.set("client_secret", params.clientSecret);
  url.searchParams.set("access_token", params.accessToken);

  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    throw new ThreadsApiError(await readError(response), response.status);
  }
  const payload = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!payload.access_token) {
    throw new ThreadsApiError("Threads did not return a long-lived token.", response.status);
  }
  const seconds = typeof payload.expires_in === "number" ? payload.expires_in : 60 * 24 * 60 * 60;
  return { accessToken: payload.access_token, expiresAt: new Date(Date.now() + seconds * 1000) };
}

/** Extends a long-lived token. Threads only allows this on tokens older than 24h. */
export async function refreshThreadsToken(params: {
  accessToken: string;
}): Promise<{ accessToken: string; expiresAt: Date }> {
  const url = new URL(`${GRAPH_URL}/refresh_access_token`);
  url.searchParams.set("grant_type", "th_refresh_token");
  url.searchParams.set("access_token", params.accessToken);

  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    throw new ThreadsApiError(await readError(response), response.status);
  }
  const payload = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!payload.access_token) {
    throw new ThreadsApiError("Threads did not refresh the token.", response.status);
  }
  const seconds = typeof payload.expires_in === "number" ? payload.expires_in : 60 * 24 * 60 * 60;
  return { accessToken: payload.access_token, expiresAt: new Date(Date.now() + seconds * 1000) };
}

export interface ThreadsProfile {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
}

export async function fetchThreadsProfile(accessToken: string): Promise<ThreadsProfile> {
  const url = new URL(`${GRAPH_URL}/${API_VERSION}/me`);
  url.searchParams.set("fields", "id,username,name,threads_profile_picture_url");
  url.searchParams.set("access_token", accessToken);

  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    throw new ThreadsApiError(await readError(response), response.status);
  }
  const payload = (await response.json()) as {
    id?: string;
    username?: string;
    name?: string;
    threads_profile_picture_url?: string;
  };
  return {
    id: String(payload.id ?? ""),
    username: payload.username ?? "",
    name: payload.name ?? "",
    avatarUrl: payload.threads_profile_picture_url ?? null,
  };
}

/* ------------------------------------------------------------------ *
 * Publishing
 * ------------------------------------------------------------------ */

/**
 * Threads publishing is two calls: create a media container, then publish it.
 * Video containers need processing time, so a provider error on the publish
 * call is surfaced as-is instead of being retried blindly.
 */
export async function publishThreadPost(params: {
  userId: string;
  accessToken: string;
  caption: string;
  imageUrl?: string;
  videoUrl?: string;
}): Promise<{ id: string; permalink: string | null }> {
  const container = new URLSearchParams({
    media_type: params.videoUrl ? "VIDEO" : params.imageUrl ? "IMAGE" : "TEXT",
    text: params.caption,
    access_token: params.accessToken,
  });
  if (params.videoUrl) container.set("video_url", params.videoUrl);
  else if (params.imageUrl) container.set("image_url", params.imageUrl);

  const created = await fetch(`${GRAPH_URL}/${API_VERSION}/${params.userId}/threads`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: container,
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!created.ok) {
    throw new ThreadsApiError(await readError(created), created.status);
  }
  const creationId = ((await created.json()) as { id?: string }).id;
  if (!creationId) {
    throw new ThreadsApiError("Threads did not return a media container id.", created.status);
  }

  const published = await fetch(`${GRAPH_URL}/${API_VERSION}/${params.userId}/threads_publish`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ creation_id: creationId, access_token: params.accessToken }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!published.ok) {
    throw new ThreadsApiError(await readError(published), published.status);
  }
  const postId = ((await published.json()) as { id?: string }).id;
  if (!postId) {
    throw new ThreadsApiError("Threads did not confirm the published post.", published.status);
  }

  // The permalink is cosmetic: never fail a publish because of it.
  let permalink: string | null = null;
  try {
    const lookup = new URL(`${GRAPH_URL}/${API_VERSION}/${postId}`);
    lookup.searchParams.set("fields", "permalink");
    lookup.searchParams.set("access_token", params.accessToken);
    const details = await fetch(lookup, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (details.ok) {
      permalink = ((await details.json()) as { permalink?: string }).permalink ?? null;
    }
  } catch {
    permalink = null;
  }

  return { id: postId, permalink };
}
