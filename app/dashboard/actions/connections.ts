"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isComposioConfigured, serverEnv } from "@/lib/env";
import {
  ComposioError,
  createConnectionLink,
  deleteConnectedAccount,
  listAuthConfigs,
  listConnectedAccounts,
} from "@/lib/composio";
import { PLATFORM_SPECS, isPlatform, type Platform } from "@/lib/platforms";

function capabilitiesFor(platform: Platform) {
  return { ...PLATFORM_SPECS[platform].capabilities };
}

export async function connectPlatform(formData: FormData) {
  const platform = String(formData.get("platform") ?? "");
  if (!isPlatform(platform)) redirect("/dashboard/accounts/connect?error=unknown_platform");

  const { user, workspace } = await requireWorkspace();

  if (!isComposioConfigured) {
    redirect("/dashboard/accounts/connect?error=composio_missing");
  }

  let authConfigId: string | undefined;
  let link: { redirectUrl: string; id?: string };

  try {
    const configs = await listAuthConfigs(platform);
    authConfigId = configs[0]?.id;
    if (!authConfigId) {
      redirect(`/dashboard/accounts/connect?error=no_auth_config&platform=${platform}`);
    }
    link = await createConnectionLink({
      authConfigId,
      userId: workspace.ownerId,
      callbackUrl: `${serverEnv.appUrl}/dashboard/accounts?connected=${platform}`,
    });
  } catch (error) {
    if (error instanceof ComposioError) {
      redirect(
        `/dashboard/accounts/connect?error=${encodeURIComponent(error.message)}&platform=${platform}`,
      );
    }
    redirect(`/dashboard/accounts/connect?error=link_failed&platform=${platform}`);
  }

  await db
    .insert(socialConnections)
    .values({
      workspaceId: workspace.id,
      platform,
      status: "pending",
      composioUserId: workspace.ownerId,
      capabilities: capabilitiesFor(platform),
      metadata: { authConfigId, pendingLinkId: link.id ?? null },
    })
    .onConflictDoNothing();

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "connection_started",
    message: `Started connecting ${PLATFORM_SPECS[platform].label}.`,
  });

  redirect(link.redirectUrl);
}

export async function syncConnections() {
  const { user, workspace } = await requireWorkspace();
  if (!isComposioConfigured) {
    redirect("/dashboard/accounts?error=composio_missing");
  }

  let accounts;
  try {
    accounts = await listConnectedAccounts({ userId: workspace.ownerId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Composio request failed.";
    redirect(`/dashboard/accounts?error=${encodeURIComponent(message)}`);
  }

  let synced = 0;
  for (const account of accounts) {
    if (!isPlatform(account.toolkitSlug)) continue;
    const platform = account.toolkitSlug;
    const status =
      account.status === "ACTIVE"
        ? "active"
        : account.status === "EXPIRED" || account.status === "FAILED"
          ? "expired"
          : "pending";

    const existing = await db
      .select({ id: socialConnections.id })
      .from(socialConnections)
      .where(eq(socialConnections.composioAccountId, account.id))
      .limit(1);

    if (existing[0]) {
      await db
        .update(socialConnections)
        .set({
          status,
          lastSyncedAt: new Date(),
          updatedAt: new Date(),
          capabilities: capabilitiesFor(platform),
        })
        .where(eq(socialConnections.id, existing[0].id));
    } else {
      await db.insert(socialConnections).values({
        workspaceId: workspace.id,
        platform,
        status,
        composioAccountId: account.id,
        composioUserId: workspace.ownerId,
        handle: account.alias ?? "",
        displayName: account.alias ?? PLATFORM_SPECS[platform].label,
        capabilities: capabilitiesFor(platform),
        metadata: { composioStatus: account.status },
        lastSyncedAt: new Date(),
      });
    }
    synced += 1;
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "connections_synced",
    message: `Synced ${synced} connected account${synced === 1 ? "" : "s"} from Composio.`,
  });

  revalidatePath("/dashboard/accounts");
  revalidatePath("/dashboard");
  redirect(`/dashboard/accounts?synced=${synced}`);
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

  await db
    .update(socialConnections)
    .set({ status: "disconnected", updatedAt: new Date(), lastError: null })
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
