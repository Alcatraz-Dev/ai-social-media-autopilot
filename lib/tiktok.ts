import "server-only";

import { createOAuthState, verifyOAuthState } from "@/lib/oauth-state";

/**
 * TikTok API client for the app's own developer app.
 *
 * TikTok is connected here instead of through Composio for a specific reason:
 * TikTok's token endpoint wants `client_key`, which Composio's custom-auth
 * flow does not send (it posts `client_id`), so every exchange is rejected.
 * These calls are the documented Login Kit and Content Posting API.
 */

const AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/";
const API_URL = "https://open.tiktokapis.com";

/** `user.info.basic` proves the account; `video.publish` is direct posting. */
export const TIKTOK_SCOPES = ["user.info.basic", "video.publish"] as const;

/** Cookie that carries the signed OAuth state from /connect to /callback. */
export const TIKTOK_STATE_COOKIE = "tiktok_oauth_state";

export interface TikTokCredentials {
  clientKey: string;
  clientSecret: string;
}

export class TikTokApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "TikTokApiError";
    this.status = status;
  }
}

/** TikTok calls the client id a "client key"; both env names are accepted. */
export function tiktokCredentials(): TikTokCredentials | null {
  const clientKey =
    process.env.TIKTOK_CLIENT_KEY?.trim() || process.env.TIKTOK_CLIENT_ID?.trim();
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  return clientKey && clientSecret ? { clientKey, clientSecret } : null;
}

export function tiktokRedirectUri(origin: string): string {
  const pinned = process.env.TIKTOK_REDIRECT_URI?.trim();
  return pinned || `${origin.replace(/\/+$/, "")}/api/tiktok/callback`;
}

export function tiktokAuthorizeUrl(params: {
  clientKey: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_key", params.clientKey);
  url.searchParams.set("scope", TIKTOK_SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export function createTikTokState(workspaceId: string): string {
  return createOAuthState("tiktok", workspaceId);
}

export function verifyTikTokState(value: string | undefined | null): string | null {
  return verifyOAuthState("tiktok", value);
}

/* ------------------------------------------------------------------ *
 * Tokens
 * ------------------------------------------------------------------ */

interface TikTokTokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_expires_in?: number;
  open_id?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(body: URLSearchParams): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  refreshExpiresAt: Date;
  openId: string;
}> {
  const response = await fetch(`${API_URL}/v2/oauth/token/`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "cache-control": "no-cache" },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  const raw = await response.text();
  let payload: TikTokTokenResponse = {};
  try {
    payload = JSON.parse(raw) as TikTokTokenResponse;
  } catch {
    throw new TikTokApiError(raw.slice(0, 300) || `TikTok responded ${response.status}.`, response.status);
  }

  if (!response.ok || !payload.access_token) {
    throw new TikTokApiError(
      payload.error_description || payload.error || raw.slice(0, 300) || "TikTok did not return a token.",
      response.status,
    );
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? "",
    expiresAt: new Date(Date.now() + (payload.expires_in ?? 86_400) * 1000),
    refreshExpiresAt: new Date(Date.now() + (payload.refresh_expires_in ?? 31_536_000) * 1000),
    openId: payload.open_id ?? "",
  };
}

export function exchangeTikTokCode(params: {
  code: string;
  redirectUri: string;
  credentials: TikTokCredentials;
}) {
  return tokenRequest(
    new URLSearchParams({
      client_key: params.credentials.clientKey,
      client_secret: params.credentials.clientSecret,
      code: params.code,
      grant_type: "authorization_code",
      redirect_uri: params.redirectUri,
    }),
  );
}

export function refreshTikTokToken(params: {
  refreshToken: string;
  credentials: TikTokCredentials;
}) {
  return tokenRequest(
    new URLSearchParams({
      client_key: params.credentials.clientKey,
      client_secret: params.credentials.clientSecret,
      grant_type: "refresh_token",
      refresh_token: params.refreshToken,
    }),
  );
}

export interface TikTokProfile {
  openId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export async function fetchTikTokProfile(accessToken: string): Promise<TikTokProfile> {
  const url = new URL(`${API_URL}/v2/user/info/`);
  // `username` needs user.info.profile; asking for it with only user.info.basic
  // makes TikTok reject the whole call with an invalid-scope error.
  url.searchParams.set("fields", "open_id,union_id,avatar_url,display_name");

  const response = await fetch(url, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const payload = (await response.json().catch(() => null)) as
    | {
        data?: { user?: { open_id?: string; username?: string; display_name?: string; avatar_url?: string } };
        error?: { code?: string; message?: string };
      }
    | null;

  if (!response.ok || (payload?.error?.code && payload.error.code !== "ok")) {
    throw new TikTokApiError(
      payload?.error?.message || `TikTok responded ${response.status}.`,
      response.status,
    );
  }

  const user = payload?.data?.user ?? {};
  return {
    openId: user.open_id ?? "",
    username: user.username ?? user.display_name ?? "",
    displayName: user.display_name ?? user.username ?? "",
    avatarUrl: user.avatar_url ?? null,
  };
}

/* ------------------------------------------------------------------ *
 * Publishing (Content Posting API)
 *
 * Direct Post only works for audited apps; an unaudited client is rejected by
 * the provider and that error is surfaced verbatim.
 * ------------------------------------------------------------------ */

interface PublishInit {
  publish_id?: string;
}

async function contentPosting(path: string, accessToken: string, body: unknown) {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(40_000),
  });

  const raw = await response.text();
  let payload: { data?: PublishInit; error?: { code?: string; message?: string; log_id?: string } } = {};
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new TikTokApiError(raw.slice(0, 300) || `TikTok responded ${response.status}.`, response.status);
  }

  const code = payload.error?.code;
  if (!response.ok || (code && code !== "ok") || !payload.data?.publish_id) {
    throw new TikTokApiError(
      payload.error?.message || code || raw.slice(0, 300) || "TikTok did not accept the post.",
      response.status,
    );
  }
  return payload.data.publish_id;
}

export async function publishTikTokVideo(params: {
  accessToken: string;
  caption: string;
  videoUrl: string;
}): Promise<{ id: string; permalink: null }> {
  const publishId = await contentPosting("/v2/post/publish/video/init/", params.accessToken, {
    post_info: {
      title: params.caption.slice(0, 2200),
      privacy_level: "PUBLIC_TO_EVERYONE",
      disable_comment: false,
      disable_duet: false,
      disable_stitch: false,
    },
    source_info: { source: "PULL_FROM_URL", video_url: params.videoUrl },
  });
  return { id: publishId, permalink: null };
}

export async function publishTikTokPhotos(params: {
  accessToken: string;
  caption: string;
  imageUrls: string[];
}): Promise<{ id: string; permalink: null }> {
  const publishId = await contentPosting("/v2/post/publish/content/init/", params.accessToken, {
    post_info: {
      title: params.caption.slice(0, 90),
      description: params.caption.slice(0, 4000),
      privacy_level: "PUBLIC_TO_EVERYONE",
      auto_add_music: true,
    },
    source_info: {
      source: "PULL_FROM_URL",
      photo_cover_index: 0,
      photo_images: params.imageUrls.slice(0, 35),
    },
    media_type: "PHOTO",
  });
  return { id: publishId, permalink: null };
}
