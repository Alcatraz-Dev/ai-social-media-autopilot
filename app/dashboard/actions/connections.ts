"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isComposioConfigured, serverEnv } from "@/lib/env";
import {
  ComposioError,
  createConnectionLink,
  deleteConnectedAccount,
  ensureAuthConfig,
} from "@/lib/composio";
import { reconcileConnections } from "@/lib/connections";
import {
  COMPOSIO_NEEDS_OWN_OAUTH,
  PLATFORM_SPECS,
  isPlatform,
  type Platform,
} from "@/lib/platforms";

function capabilitiesFor(platform: Platform) {
  return { ...PLATFORM_SPECS[platform].capabilities };
}

/**
 * Where Composio should send the user after consent. Built from the request so
 * local development returns to localhost:3000 and deployed runs return to the
 * deployment's own host, regardless of NEXT_PUBLIC_APP_URL.
 */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("host");
  if (!host) return serverEnv.appUrl;
  const protocol = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

/**
 * Creates the hosted auth link, records the placeholder row and sends the user
 * to the provider's consent screen. Managed networks and networks that use your
 * own OAuth app differ only in how their auth config was obtained.
 */
async function beginConnection(
  platform: Platform,
  authConfigId: string,
  session: { user: { id: string }; workspace: { id: string; ownerId: string } },
): Promise<never> {
  const { user, workspace } = session;

  let link: { redirectUrl: string; id?: string };
  try {
    const origin = await requestOrigin();
    link = await createConnectionLink({
      authConfigId,
      userId: workspace.ownerId,
      callbackUrl: `${origin}/dashboard/accounts?connected=${platform}`,
    });
  } catch (error) {
    if (error instanceof ComposioError) {
      redirect(
        `/dashboard/accounts/connect?error=${encodeURIComponent(error.message)}&platform=${platform}`,
      );
    }
    redirect(`/dashboard/accounts/connect?error=link_failed&platform=${platform}`);
  }

  const [placeholder] = await db
    .select()
    .from(socialConnections)
    .where(
      and(
        eq(socialConnections.workspaceId, workspace.id),
        eq(socialConnections.platform, platform),
        ne(socialConnections.status, "disconnected"),
      ),
    )
    .orderBy(desc(socialConnections.createdAt))
    .limit(1);

  if (placeholder) {
    // Keep a confirmed grant confirmed; only an unverified row moves back to pending.
    await db
      .update(socialConnections)
      .set({
        status: placeholder.status === "active" ? "active" : "pending",
        capabilities: capabilitiesFor(platform),
        metadata: { ...placeholder.metadata, authConfigId, pendingLinkId: link.id ?? null },
        updatedAt: new Date(),
      })
      .where(eq(socialConnections.id, placeholder.id));
  } else {
    await db.insert(socialConnections).values({
      workspaceId: workspace.id,
      platform,
      status: "pending",
      composioUserId: workspace.ownerId,
      capabilities: capabilitiesFor(platform),
      metadata: { authConfigId, pendingLinkId: link.id ?? null },
    });
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "connection_started",
    message: `Started connecting ${PLATFORM_SPECS[platform].label}.`,
  });

  redirect(link.redirectUrl);
}

export async function connectPlatform(formData: FormData) {
  const platform = String(formData.get("platform") ?? "");
  if (!isPlatform(platform)) redirect("/dashboard/accounts/connect?error=unknown_platform");

  const { user, workspace } = await requireWorkspace();

  // Threads and TikTok run this app's own consent screen. Going through a
  // Composio link would hand the network backend.composio.dev's redirect_uri,
  // which the TikTok app has not allow-listed, so the consent screen always
  // failed with a redirect_uri error.
  if (COMPOSIO_NEEDS_OWN_OAUTH.includes(platform)) {
    redirect(`/api/${platform}/connect`);
  }

  if (!isComposioConfigured) {
    redirect("/dashboard/accounts/connect?error=composio_missing");
  }

  let authConfigId: string;
  try {
    // Creates a Composio-managed auth config on first use; the API key is
    // enough, so a brand-new project no longer needs manual dashboard setup.
    authConfigId = await ensureAuthConfig(platform);
  } catch (error) {
    const message = error instanceof Error ? error.message : "link_failed";
    redirect(`/dashboard/accounts/connect?error=${encodeURIComponent(message)}&platform=${platform}`);
  }

  await beginConnection(platform, authConfigId, { user, workspace });
}

/**
 * WhatsApp has no feed: a publish is a Cloud API message to one recipient. The
 * destination and the optional approved template are stored on the connection
 * so the publisher can reuse them. The sender's phone_number_id is not asked
 * for: the publisher discovers it from the business account and caches it.
 */
export async function saveWhatsAppTarget(formData: FormData) {
  const { workspace } = await requireWorkspace();
  const connectionId = String(formData.get("connectionId") ?? "");
  const digits = String(formData.get("recipient") ?? "").replace(/[^\d]/g, "");
  const templateName = String(formData.get("templateName") ?? "").trim();
  const templateLanguage = String(formData.get("templateLanguage") ?? "").trim();

  const [connection] = await db
    .select()
    .from(socialConnections)
    .where(
      and(
        eq(socialConnections.id, connectionId),
        eq(socialConnections.workspaceId, workspace.id),
      ),
    )
    .limit(1);

  if (!connection || connection.platform !== "whatsapp") {
    redirect("/dashboard/accounts?error=unknown_connection");
  }
  if (digits.length < 8) {
    redirect("/dashboard/accounts?error=whatsapp_recipient");
  }

  await db
    .update(socialConnections)
    .set({
      metadata: {
        ...connection.metadata,
        waRecipient: digits,
        waTemplateName: templateName,
        waTemplateLanguage: templateLanguage || "en_US",
      },
      updatedAt: new Date(),
    })
    .where(eq(socialConnections.id, connection.id));

  revalidatePath("/dashboard/accounts");
  redirect("/dashboard/accounts?saved=whatsapp");
}

export async function syncConnections() {
  const { user, workspace } = await requireWorkspace();
  if (!isComposioConfigured) {
    redirect("/dashboard/accounts?error=composio_missing");
  }

  let result: { synced: number; active: number };
  try {
    result = await reconcileConnections({
      workspaceId: workspace.id,
      composioUserId: workspace.ownerId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Composio request failed.";
    redirect(`/dashboard/accounts?error=${encodeURIComponent(message)}`);
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "connections_synced",
    message: `Synced ${result.synced} connected account${
      result.synced === 1 ? "" : "s"
    } from Composio (${result.active} active).`,
  });

  revalidatePath("/dashboard/accounts");
  revalidatePath("/dashboard");
  redirect(`/dashboard/accounts?synced=${result.synced}`);
}

export async function disconnectAccount(formData: FormData) {
  const id = String(formData.get("connectionId") ?? "");
  const { user, workspace } = await requireWorkspace();

  const [connection] = await db
    .select()
    .from(socialConnections)
    .where(eq(socialConnections.id, id))
    .limit(1);

  if (!connection || connection.workspaceId !== workspace.id) {
    redirect("/dashboard/accounts?error=not_found");
  }

  let note = "Disconnected locally.";
  if (connection.composioAccountId && isComposioConfigured) {
    try {
      await deleteConnectedAccount(connection.composioAccountId);
      note = "Disconnected locally and revoked at the provider.";
    } catch (error) {
      note = `Disconnected locally, but the provider revoke failed: ${
        error instanceof Error ? error.message : "unknown error"
      }`;
    }
  }

  // A grant this app holds itself (Threads) is destroyed with the row; a
  // Composio-held grant is revoked above and no token was ever stored here.
  await db
    .update(socialConnections)
    .set({
      status: "disconnected",
      updatedAt: new Date(),
      lastError: null,
      accessTokenCipher: null,
      refreshTokenCipher: null,
      tokenExpiresAt: null,
    })
    .where(eq(socialConnections.id, connection.id));

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "connection_removed",
    message: `Removed ${connection.platform} connection. ${note}`,
  });

  revalidatePath("/dashboard/accounts");
  redirect("/dashboard/accounts?disconnected=1");
}
