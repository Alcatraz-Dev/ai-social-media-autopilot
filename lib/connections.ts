import "server-only";

import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { socialConnections } from "@/db/schema";
import { listConnectedAccounts, type ComposioAccount } from "@/lib/composio";
import { PLATFORM_SPECS, isPlatform, type Platform } from "@/lib/platforms";

export type ConnectionStatus = "active" | "pending" | "expired" | "error";

/** Composio reports INITIATED until the user finishes the provider consent screen. */
export function connectionStatusFromComposio(status: string): ConnectionStatus {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return "active";
    case "EXPIRED":
      return "expired";
    case "FAILED":
    case "ERROR":
      return "error";
    default:
      return "pending";
  }
}

const STATUS_RANK: Record<string, number> = { ACTIVE: 0, INITIATED: 1, INITIATING: 1, INITIALIZING: 1 };

function rank(account: ComposioAccount): number {
  return STATUS_RANK[account.status.toUpperCase()] ?? 2;
}

/** Prefers a live grant, then the most recently created one. */
function pickGrant(accounts: ComposioAccount[]): ComposioAccount {
  return [...accounts].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
  })[0];
}

/**
 * Reads the workspace owner's connected accounts from Composio and links them to
 * the workspace's connection rows.
 *
 * Rows are matched by Composio account id first and then by platform, because
 * `connectPlatform` has to store a placeholder (platform + "pending") before the
 * provider grant exists. Matching only by id would leave that placeholder pending
 * forever while inserting a duplicate row beside it.
 */
export async function reconcileConnections(params: {
  workspaceId: string;
  composioUserId: string;
}): Promise<{ synced: number; active: number }> {
  const accounts = await listConnectedAccounts({ userId: params.composioUserId });

  const byPlatform = new Map<Platform, ComposioAccount[]>();
  for (const account of accounts) {
    if (!isPlatform(account.toolkitSlug)) continue;
    const list = byPlatform.get(account.toolkitSlug) ?? [];
    list.push(account);
    byPlatform.set(account.toolkitSlug, list);
  }

  const rows = await db
    .select()
    .from(socialConnections)
    .where(
      and(
        eq(socialConnections.workspaceId, params.workspaceId),
        ne(socialConnections.status, "disconnected"),
      ),
    );

  let synced = 0;
  let active = 0;
  const now = new Date();

  for (const [platform, grants] of byPlatform) {
    // A row that holds its own sealed grant (Threads, TikTok) is this app's
    // connection, not Composio's. Composio still lists the abandoned link from
    // before the native flow, so syncing would demote a working grant to
    // "pending" — skip those platforms entirely.
    const heldHere = rows.some(
      (row) =>
        row.platform === platform &&
        (row.accessTokenCipher !== null || row.metadata?.authMode === "native"),
    );
    if (heldHere) continue;

    const grant = pickGrant(grants);
    const status = connectionStatusFromComposio(grant.status);
    const existing = rows.filter((row) => row.platform === platform);
    const target =
      existing.find((row) => row.composioAccountId === grant.id) ??
      existing.find((row) => !row.composioAccountId);

    const values = {
      status,
      composioAccountId: grant.id,
      composioUserId: params.composioUserId,
      handle: grant.alias ? grant.alias.replace(/^@/, "") : target?.handle ?? "",
      displayName: grant.alias ?? (target?.displayName || PLATFORM_SPECS[platform].label),
      capabilities: { ...PLATFORM_SPECS[platform].capabilities },
      // Keep cached provider details (e.g. the Facebook Page id) across syncs.
      metadata: { ...(target?.metadata ?? {}), composioStatus: grant.status },
      lastSyncedAt: now,
      updatedAt: now,
      ...(status === "active" ? { lastError: null } : {}),
    };

    if (target) {
      await db.update(socialConnections).set(values).where(eq(socialConnections.id, target.id));
      // Placeholders from an abandoned consent attempt have no provider grant; drop them.
      for (const leftover of existing) {
        if (leftover.id !== target.id && !leftover.composioAccountId) {
          await db.delete(socialConnections).where(eq(socialConnections.id, leftover.id));
        }
      }
    } else {
      await db.insert(socialConnections).values({
        workspaceId: params.workspaceId,
        platform,
        ...values,
      });
    }

    synced += 1;
    if (status === "active") active += 1;
  }

  // Mark placeholders with no grant as checked, so "never verified" is a
  // one-shot condition instead of a Composio call on every render.
  await db
    .update(socialConnections)
    .set({ lastSyncedAt: now, updatedAt: now })
    .where(
      and(
        eq(socialConnections.workspaceId, params.workspaceId),
        eq(socialConnections.status, "pending"),
        isNull(socialConnections.lastSyncedAt),
      ),
    );

  return { synced, active };
}
