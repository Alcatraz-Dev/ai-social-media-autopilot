import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { ArrowRight, Plus, RefreshCw, Unplug } from "lucide-react";
import { db } from "@/db";
import { socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isComposioConfigured } from "@/lib/env";
import { getPlatform } from "@/lib/platforms";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { PlatformIcon } from "@/components/platform-badge";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { relativeTime } from "@/lib/format";
import { ConfirmForm } from "@/components/confirm-form";
import { disconnectAccount, syncConnections } from "../actions/connections";

export const metadata: Metadata = { title: "Accounts" };
export const dynamic = "force-dynamic";

const ERROR_COPY: Record<string, string> = {
  composio_missing: "Composio is not configured, so no OAuth flow can start.",
  not_found: "That connection does not belong to this workspace.",
};

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; disconnected?: string; synced?: string; error?: string }>;
}) {
  const { workspace } = await requireWorkspace();
  const params = await searchParams;

  const connections = await db
    .select()
    .from(socialConnections)
    .where(and(eq(socialConnections.workspaceId, workspace.id), ne(socialConnections.status, "disconnected")))
    .orderBy(desc(socialConnections.createdAt));

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Accounts"
        description="Each connection is a real OAuth grant held by Composio. Capabilities below reflect what the network actually allows."
        actions={
          <>
            <form action={syncConnections}>
              <Button type="submit" variant="outline" size="lg">
                <RefreshCw className="size-3.5" aria-hidden /> Sync from Composio
              </Button>
            </form>
            <Link href="/dashboard/accounts/connect">
              <Button size="lg">
                <Plus className="size-3.5" aria-hidden /> Connect account
              </Button>
            </Link>
          </>
        }
      />

      {params.error && (
        <div className="mb-5 rounded-lg border border-[var(--danger-ink)]/20 bg-[var(--danger-soft)] px-4 py-3 text-[12.5px] text-[var(--danger-ink)]">
          {ERROR_COPY[params.error] ?? decodeURIComponent(params.error)}
        </div>
      )}
      {params.synced && (
        <div className="mb-5 rounded-lg border border-[var(--success-ink)]/20 bg-[var(--success-soft)] px-4 py-3 text-[12.5px] text-[var(--success-ink)]">
          Synced {params.synced} account{params.synced === "1" ? "" : "s"} from Composio.
          {Number(params.synced) === 0 &&
            " No connected accounts were returned — if you just authorised, run the sync again."}
        </div>
      )}
      {params.connected && (
        <div className="mb-5 rounded-lg border border-[var(--accent-ink)]/20 bg-[var(--accent-soft)] px-4 py-3 text-[12.5px] text-[var(--accent-ink)]">
          Authorization returned for {params.connected}. Run “Sync from Composio” to confirm the
          connection status before publishing.
        </div>
      )}
      {params.disconnected && (
        <div className="mb-5 rounded-lg border border-border bg-muted px-4 py-3 text-[12.5px] text-muted-foreground">
          Connection removed. Past posts and comments stay in your history.
        </div>
      )}

      {!isComposioConfigured && (
        <div className="mb-5 rounded-xl border border-[var(--warn-ink)]/25 bg-[var(--warn-soft)] p-4">
          <p className="text-[13px] font-medium text-[var(--warn-ink)]">Composio is not configured</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--warn-ink)]/90">
            Add <code className="rounded bg-black/5 px-1">COMPOSIO_API_KEY</code> to{" "}
            <code className="rounded bg-black/5 px-1">.env</code> and restart. Without it, SOCIALIQ
            shows the platform matrix and setup requirements but cannot start an OAuth flow or
            confirm account status.
          </p>
        </div>
      )}

      <SectionHeading
        title={`${connections.length} connected account${connections.length === 1 ? "" : "s"}`}
        description="Connections are scoped to your workspace and never shared between tenants."
      />

      {connections.length === 0 ? (
        <EmptyState
          icon={Unplug}
          title="No channels connected yet"
          description="Connect Instagram, Facebook Pages, TikTok, YouTube, LinkedIn or Threads. Publishing and inbox features unlock per network once its grant is active."
          action={
            <Link href="/dashboard/accounts/connect">
              <Button>
                Review platforms <ArrowRight className="size-3.5" aria-hidden />
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {connections.map((connection) => {
            const spec = getPlatform(connection.platform);
            if (!spec) return null;
            return (
              <article key={connection.id} className="surface flex flex-col p-4">
                <div className="flex items-start gap-3">
                  <PlatformIcon platform={connection.platform} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[14px] font-medium">{spec.label}</p>
                      <StatusBadge status={connection.status} />
                    </div>
                    <p className="truncate text-[12px] text-muted-foreground">
                      {connection.handle
                        ? `@${connection.handle.replace(/^@/, "")}`
                        : connection.displayName || "Handle not reported by the provider"}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-[11.5px]">
                  <div>
                    <dt className="text-muted-foreground">Provider ref</dt>
                    <dd className="truncate font-mono text-[10.5px]">
                      {connection.composioAccountId ?? "not assigned"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Last checked</dt>
                    <dd>{connection.lastSyncedAt ? relativeTime(connection.lastSyncedAt) : "never"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Publishing</dt>
                    <dd className="capitalize">{connection.capabilities.publish?.replace("-", " ")}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Comment API</dt>
                    <dd className="capitalize">
                      {connection.capabilities.readComments?.replace("-", " ")}
                    </dd>
                  </div>
                </dl>

                {connection.lastError && (
                  <p className="mt-3 rounded-md bg-[var(--danger-soft)] px-2.5 py-2 text-[11.5px] text-[var(--danger-ink)]">
                    {connection.lastError}
                  </p>
                )}

                <div className="mt-4 flex items-center justify-end gap-2">
                  <Link
                    href={`/dashboard/publisher?platform=${connection.platform}`}
                    className="text-[11.5px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    Compose
                  </Link>
                  <ConfirmForm
                    action={disconnectAccount}
                    fields={{ connectionId: connection.id }}
                    title={`Disconnect ${spec.label}?`}
                    description="SOCIALIQ revokes the provider grant and stops all publishing and automation for this account. Existing posts and comments remain in your history."
                    confirmLabel="Disconnect"
                    destructive
                    className="inline-flex h-7 items-center rounded-md px-2 text-[11.5px] text-destructive hover:bg-destructive/10"
                  >
                    Disconnect
                  </ConfirmForm>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
