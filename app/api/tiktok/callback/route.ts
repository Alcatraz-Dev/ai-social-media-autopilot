import { NextResponse } from "next/server";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, socialConnections } from "@/db/schema";
import { ensureWorkspace, getCurrentUser } from "@/lib/session";
import { sealToken } from "@/lib/token-vault";
import { readCookie } from "@/lib/oauth-state";
import { PLATFORM_SPECS } from "@/lib/platforms";
import {
  TIKTOK_STATE_COOKIE,
  TikTokApiError,
  exchangeTikTokCode,
  fetchTikTokProfile,
  tiktokCredentials,
  tiktokRedirectUri,
  verifyTikTokState,
} from "@/lib/tiktok";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * TikTok returns here with a single-use code and the signed state. This
 * exchanges the code (with `client_key`, which is what TikTok requires), stores
 * both tokens sealed against the workspace, and returns to Accounts.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const setupError = (code: string) => {
    const target = new URL("/dashboard/accounts/connect", url.origin);
    target.searchParams.set("error", code);
    target.searchParams.set("platform", "tiktok");
    const response = NextResponse.redirect(target);
    response.cookies.delete(TIKTOK_STATE_COOKIE);
    return response;
  };
  const done = () => {
    const target = new URL("/dashboard/accounts", url.origin);
    target.searchParams.set("connected", "tiktok");
    const response = NextResponse.redirect(target);
    response.cookies.delete(TIKTOK_STATE_COOKIE);
    return response;
  };

  const denied = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (denied) return setupError("tiktok_denied");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = readCookie(request, TIKTOK_STATE_COOKIE);

  if (!code || !state || !cookieState || state !== cookieState) {
    return setupError("tiktok_state");
  }
  const stateWorkspaceId = verifyTikTokState(state);
  if (!stateWorkspaceId) return setupError("tiktok_state");

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));

  const workspace = await ensureWorkspace(user);
  if (workspace.id !== stateWorkspaceId) return setupError("tiktok_state");

  const credentials = tiktokCredentials();
  if (!credentials) return setupError("tiktok_credentials");

  let profile;
  let token;
  try {
    token = await exchangeTikTokCode({
      code,
      redirectUri: tiktokRedirectUri(url.origin),
      credentials,
    });
    profile = await fetchTikTokProfile(token.accessToken);
  } catch (error) {
    const message = error instanceof TikTokApiError ? error.message : "The token exchange failed.";
    console.warn("[socialiq] TikTok connect failed:", message);
    return setupError(`tiktok_exchange_failed: ${message}`.slice(0, 400));
  }

  const openId = profile.openId || token.openId;
  if (!openId) return setupError("tiktok_profile");

  const values = {
    status: "active",
    handle: profile.username,
    displayName: profile.displayName || profile.username || PLATFORM_SPECS.tiktok.label,
    avatarUrl: profile.avatarUrl,
    accessTokenCipher: sealToken(token.accessToken),
    refreshTokenCipher: token.refreshToken ? sealToken(token.refreshToken) : null,
    tokenExpiresAt: token.expiresAt,
    capabilities: { ...PLATFORM_SPECS.tiktok.capabilities },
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
        eq(socialConnections.platform, "tiktok"),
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
        composioAccountId: null,
        composioUserId: null,
        metadata: { ...existing.metadata, authMode: "native", tiktokOpenId: openId },
      })
      .where(eq(socialConnections.id, existing.id));
  } else {
    await db.insert(socialConnections).values({
      workspaceId: workspace.id,
      platform: "tiktok",
      ...values,
      metadata: { authMode: "native", tiktokOpenId: openId },
    });
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "connection_connected",
    message: `Connected TikTok as ${profile.username || profile.displayName || openId}.`,
  });

  return done();
}
