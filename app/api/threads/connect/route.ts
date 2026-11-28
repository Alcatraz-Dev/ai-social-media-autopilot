import { NextResponse } from "next/server";
import { ensureWorkspace, getCurrentUser } from "@/lib/session";
import { isTokenVaultConfigured } from "@/lib/token-vault";
import {
  THREADS_STATE_COOKIE,
  createThreadsState,
  threadsAuthorizeUrl,
  threadsCredentials,
  threadsRedirectUri,
} from "@/lib/threads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Starts the Threads consent screen for the signed-in workspace.
 *
 * Threads is connected without Composio: its token exchange fails there for
 * every callback URI, while the same app credentials exchange correctly when
 * called directly (see `lib/threads.ts`).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const connectUrl = new URL("/dashboard/accounts/connect", url.origin);

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", url.origin));
  }

  const credentials = threadsCredentials();
  if (!credentials) {
    connectUrl.searchParams.set("error", "threads_credentials");
    connectUrl.searchParams.set("platform", "threads");
    return NextResponse.redirect(connectUrl);
  }
  if (!isTokenVaultConfigured()) {
    connectUrl.searchParams.set("error", "token_vault_missing");
    connectUrl.searchParams.set("platform", "threads");
    return NextResponse.redirect(connectUrl);
  }

  const workspace = await ensureWorkspace(user);
  const state = createThreadsState(workspace.id);
  const redirectUri = threadsRedirectUri(url.origin);

  // The signed state cookie lives on the host that started the flow, so a
  // pinned THREADS_REDIRECT_URI on another host can never finish here. Say so
  // instead of returning a state mismatch.
  if (new URL(redirectUri).host !== url.host) {
    connectUrl.searchParams.set("error", "threads_https");
    connectUrl.searchParams.set("platform", "threads");
    return NextResponse.redirect(connectUrl);
  }

  const response = NextResponse.redirect(
    threadsAuthorizeUrl({ clientId: credentials.clientId, redirectUri, state }),
  );
  response.cookies.set(THREADS_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: url.protocol === "https:",
    path: "/api/threads",
    maxAge: 600,
  });
  return response;
}
