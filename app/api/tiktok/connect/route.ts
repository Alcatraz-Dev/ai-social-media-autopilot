import { NextResponse } from "next/server";
import { ensureWorkspace, getCurrentUser } from "@/lib/session";
import { isTokenVaultConfigured } from "@/lib/token-vault";
import {
  TIKTOK_STATE_COOKIE,
  createTikTokState,
  tiktokAuthorizeUrl,
  tiktokCredentials,
  tiktokRedirectUri,
} from "@/lib/tiktok";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts the TikTok consent screen for the signed-in workspace. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const connectUrl = new URL("/dashboard/accounts/connect", url.origin);

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", url.origin));
  }

  const credentials = tiktokCredentials();
  if (!credentials) {
    connectUrl.searchParams.set("error", "tiktok_credentials");
    connectUrl.searchParams.set("platform", "tiktok");
    return NextResponse.redirect(connectUrl);
  }
  if (!isTokenVaultConfigured()) {
    connectUrl.searchParams.set("error", "token_vault_missing");
    connectUrl.searchParams.set("platform", "tiktok");
    return NextResponse.redirect(connectUrl);
  }

  const workspace = await ensureWorkspace(user);
  const state = createTikTokState(workspace.id);
  const redirectUri = tiktokRedirectUri(url.origin);

  // TikTok only allow-lists HTTPS callbacks, and the signed state cookie lives
  // on the host that started the flow — so this can only finish when the
  // callback is https and on this same host. Say that here instead of handing
  // the user to TikTok's "redirect_uri" rejection page.
  if (!redirectUri.startsWith("https://") || new URL(redirectUri).host !== url.host) {
    connectUrl.searchParams.set("error", "tiktok_https");
    connectUrl.searchParams.set("platform", "tiktok");
    return NextResponse.redirect(connectUrl);
  }

  const response = NextResponse.redirect(
    tiktokAuthorizeUrl({ clientKey: credentials.clientKey, redirectUri, state }),
  );
  response.cookies.set(TIKTOK_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: url.protocol === "https:",
    path: "/api/tiktok",
    maxAge: 600,
  });
  return response;
}
