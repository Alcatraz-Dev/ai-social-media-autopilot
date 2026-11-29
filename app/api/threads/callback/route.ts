import { NextResponse } from "next/server";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, socialConnections } from "@/db/schema";
import { ensureWorkspace, getCurrentUser } from "@/lib/session";
import { sealToken } from "@/lib/token-vault";
import { PLATFORM_SPECS } from "@/lib/platforms";
import {
  THREADS_STATE_COOKIE,
  ThreadsApiError,
  classifyThreadsError,
  exchangeThreadsCode,
  exchangeThreadsLongLived,
  fetchThreadsProfile,
  threadsCredentials,
  threadsRedirectUri,
  verifyThreadsState,
} from "@/lib/threads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Threads returns here with a single-use code. This exchanges it for a
 * short-lived token, upgrades that to a 60-day token, stores it sealed against
 * the workspace's connection row, and sends the user back to Accounts.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (params: Record<string, string>) => {
    const target = new URL("/dashboard/accounts", url.origin);
    for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
    const response = NextResponse.redirect(target);
    response.cookies.delete(THREADS_STATE_COOKIE);
    return response;
  };
  const setupError = (code: string, detail?: string) => {
    const target = new URL("/dashboard/accounts/connect", url.origin);
    target.searchParams.set("error", code);
    target.searchParams.set("platform", "threads");
    // Meta's own sentence is the fastest way to tell a role problem from a
    // credentials problem, so it travels with the redirect.
    if (detail) target.searchParams.set("detail", detail.slice(0, 300));
    const response = NextResponse.redirect(target);
    response.cookies.delete(THREADS_STATE_COOKIE);
    return response;
  };

  const denied = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (denied) return setupError("threads_denied");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${THREADS_STATE_COOKIE}=`))
    ?.slice(THREADS_STATE_COOKIE.length + 1);

  // The state must be the one this browser was issued, and still signed by us.
  if (!code || !state || !cookieState || state !== decodeURIComponent(cookieState)) {
    return setupError("threads_state");
  }
  const stateWorkspaceId = verifyThreadsState(state);
  if (!stateWorkspaceId) return setupError("threads_state");

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));

  const workspace = await ensureWorkspace(user);
  if (workspace.id !== stateWorkspaceId) return setupError("threads_state");

  const credentials = threadsCredentials();
  if (!credentials) return setupError("threads_credentials");

  let profile;
  let token: { accessToken: string; expiresAt: Date };
  try {
    const short = await exchangeThreadsCode({
      code,
      redirectUri: threadsRedirectUri(url.origin),
      credentials,
    });
    token = await exchangeThreadsLongLived({
      accessToken: short.accessToken,
      clientSecret: credentials.clientSecret,
    });
    profile = await fetchThreadsProfile(token.accessToken);
  } catch (error) {
    const message = error instanceof ThreadsApiError ? error.message : "The token exchange failed.";
    console.warn("[socialiq] Threads connect failed:", message);
    const kind = classifyThreadsError(message);
    if (kind === "permission" || kind === "review") return setupError("threads_permission", message);
    if (kind === "expired") return setupError("threads_code");
    if (kind === "rate") return setupError("threads_rate");
    // Unknown provider failure: keep a short detail so it can be diagnosed.
    return setupError(`threads_exchange_failed: ${message}`.slice(0, 300));
  }

  if (!profile.id) return setupError("threads_profile");

  const values = {
    status: "active",
    handle: profile.username,
    displayName: profile.name || profile.username || PLATFORM_SPECS.threads.label,
    avatarUrl: profile.avatarUrl,
    accessTokenCipher: sealToken(token.accessToken),
    tokenExpiresAt: token.expiresAt,
    capabilities: { ...PLATFORM_SPECS.threads.capabilities },
    lastError: null,
    lastSyncedAt: new Date(),
    updatedAt: new Date(),
  };

  const [existing] = await db
    .select()
    .from(socialConnections)
    .where(
      and(
        eq(socialConnections.workspaceId, workspace.id),
        eq(socialConnections.platform, "threads"),
        ne(socialConnections.status, "disconnected"),
      ),
    )
    .orderBy(desc(socialConnections.createdAt))
    .limit(1);

  if (existing) {
    await db
      .update(socialConnections)
      .set({
        ...values,
        // A native grant replaces any Composio-held one for this workspace.
        composioAccountId: null,
        composioUserId: null,
        metadata: { ...existing.metadata, authMode: "native", threadsUserId: profile.id },
      })
      .where(eq(socialConnections.id, existing.id));
  } else {
    await db.insert(socialConnections).values({
      workspaceId: workspace.id,
      platform: "threads",
      ...values,
      metadata: { authMode: "native", threadsUserId: profile.id },
    });
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "connection_connected",
    message: `Connected Threads as @${profile.username || profile.id}.`,
  });

  return back({ connected: "threads" });
}
