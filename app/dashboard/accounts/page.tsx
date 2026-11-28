import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Info,
  Plus,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { db } from "@/db";
import { socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isComposioConfigured } from "@/lib/env";
import { reconcileConnections } from "@/lib/connections";
import {
  COMPOSIO_NEEDS_OWN_OAUTH,
  PLATFORM_LIST,
  capabilityLabel,
  getPlatform,
  type CapabilityState,
  type Platform,
} from "@/lib/platforms";
import { listAuthConfigs } from "@/lib/composio";
import { threadsCredentials } from "@/lib/threads";
import { tiktokCredentials } from "@/lib/tiktok";
import { isTokenVaultConfigured } from "@/lib/token-vault";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Metric } from "@/components/metric";
import { PlatformIcon } from "@/components/platform-badge";
import { CapabilityPill, StatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { relativeTime } from "@/lib/format";
import { ConfirmForm } from "@/components/confirm-form";
import {
  connectPlatform,
  disconnectAccount,
  saveWhatsAppTarget,
  syncConnections,
} from "../actions/connections";
import { cn } from "cn";

export const metadata: Metadata = { title: "Accounts" };
export const dynamic = "force-dynamic";

const ATTENTION_COPY: Record<string, string> = {
  pending: "The network has not confirmed this grant yet — finish the consent screen, then sync.",
  expired: "The provider grant expired. Reconnect to resume publishing.",
  error: "The provider rejected this grant. Reconnect to replace it.",
};

const ERROR_COPY: Record<string, string> = {
  composio_missing: "Composio is not configured, so no OAuth flow can start.",
  not_found: "That connection does not belong to this workspace.",
  unknown_connection: "That connection does not belong to this workspace.",
  whatsapp_recipient:
    "WhatsApp needs a full international number, digits only (for example 14155551234).",
};

function Notice({
  tone,
  children,
}: {
  tone: "success" | "danger" | "info" | "muted";
  children: React.ReactNode;
}) {
  const styles = {
    success: "border-[var(--success-ink)]/20 bg-[var(--success-soft)] text-[var(--success-ink)]",
    danger: "border-[var(--danger-ink)]/20 bg-[var(--danger-soft)] text-[var(--danger-ink)]",
    info: "border-[var(--accent-ink)]/20 bg-[var(--accent-soft)] text-[var(--accent-ink)]",
    muted: "border-border bg-muted text-muted-foreground",
  }[tone];
  const Icon = { success: CheckCircle2, danger: AlertCircle, info: Info, muted: Info }[tone];

  return (
    <div className={cn("mb-3 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-[12.5px] leading-relaxed", styles)}>
      <Icon className="mt-[2px] size-3.5 shrink-0" aria-hidden />
      <p>{children}</p>
    </div>
  );
}

function Capability({ label, state }: { label: string; state?: string }) {
  const resolved = (state ?? "unsupported") as CapabilityState;
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 sm:block">
      <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">{label}</p>
      <div className="sm:mt-1">
        <CapabilityPill state={resolved} label={capabilityLabel(resolved)} />
      </div>
    </div>
  );
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{
    connected?: string;
    disconnected?: string;
    synced?: string;
    saved?: string;
    error?: string;
  }>;
}) {
  const { workspace } = await requireWorkspace();
  const params = await searchParams;

  const loadConnections = () =>
    db
      .select()
      .from(socialConnections)
      .where(and(eq(socialConnections.workspaceId, workspace.id), ne(socialConnections.status, "disconnected")))
      .orderBy(desc(socialConnections.createdAt));

  let connections = await loadConnections();

  // Coming back from a consent screen, the placeholder row is still "pending"
  // until the grant is read back from Composio. Verify it here so the user does
  // not have to press Sync to see the truth. A pending row that was never
  // checked gets exactly one automatic attempt; after that Sync is explicit.
  const unverified = connections.some(
    (connection) => connection.status === "pending" && connection.lastSyncedAt === null,
  );
  let verified = false;
  if (isComposioConfigured && (params.connected !== undefined || unverified)) {
    try {
      const result = await reconcileConnections({
        workspaceId: workspace.id,
        composioUserId: workspace.ownerId,
      });
      verified = result.synced > 0;
      if (verified) connections = await loadConnections();
    } catch {
      // A failed read must not take the page down; Sync stays available.
    }
  }

  const connectedPlatforms = new Set(connections.map((connection) => connection.platform));
  const available = PLATFORM_LIST.filter((platform) => !connectedPlatforms.has(platform.key));

  // Toolkits that need your own OAuth app only become connectable once that auth
  // config exists in Composio, so readiness is read live instead of assumed from
  // the static list. Without this a configured Threads app still offered setup.
  const authConfigReady: Partial<Record<Platform, boolean>> = {};
  if (isComposioConfigured) {
    try {
      const configured = new Set((await listAuthConfigs()).map((config) => config.toolkitSlug));
      for (const platform of PLATFORM_LIST) authConfigReady[platform.key] = configured.has(platform.key);
    } catch {
      for (const platform of PLATFORM_LIST) authConfigReady[platform.key] = false;
    }
  }
  // Threads and TikTok are connected by this app, so they never wait on a
  // Composio auth config.
  const needsSetup = available.filter(
    (platform) =>
      platform.key !== "threads" &&
      platform.key !== "tiktok" &&
      COMPOSIO_NEEDS_OWN_OAUTH.includes(platform.key) &&
      !authConfigReady[platform.key],
  );
  const activeCount = connections.filter((connection) => connection.status === "active").length;
  const attentionCount = connections.filter(
    (connection) => connection.status === "pending" || connection.status === "expired" || connection.status === "error",
  ).length;

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Accounts"
        description="Each connection is a real OAuth grant — held by Composio, or encrypted here for Threads and TikTok. Capabilities below reflect what the network actually allows."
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

      {params.error && <Notice tone="danger">{ERROR_COPY[params.error] ?? decodeURIComponent(params.error)}</Notice>}
      {params.synced && (
        <Notice tone="success">
          Synced {params.synced} account{params.synced === "1" ? "" : "s"} from Composio.
          {Number(params.synced) === 0 &&
            " No connected accounts were returned — if you just authorised, run the sync again."}
        </Notice>
      )}
      {params.connected &&
        (() => {
          const returned = connections.find((connection) => connection.platform === params.connected);
          const label = getPlatform(params.connected)?.label ?? params.connected;
          if (returned?.status === "active") {
            return (
              <Notice tone="success">
                {label} is connected — the grant was verified and publishing is unlocked.
              </Notice>
            );
          }
          return (
            <Notice tone="info">
              Authorization returned for {label}
              {returned ? `, but the grant is still ${returned.status}` : " but no grant is visible yet"}.
              Finish the consent screen, then use “Sync from Composio”.
            </Notice>
          );
        })()}
      {params.saved === "whatsapp" && (
        <Notice tone="success">
          WhatsApp target saved. Sends go to that number; the template is used outside the 24-hour
          customer service window.
        </Notice>
      )}
      {params.disconnected && (
        <Notice tone="muted">Connection removed. Past posts and comments stay in your history.</Notice>
      )}

      {!isComposioConfigured && (
        <div className="mb-5 rounded-xl border border-[var(--warn-ink)]/25 bg-[var(--warn-soft)] p-4">
          <p className="text-[13px] font-medium text-[var(--warn-ink)]">Connections are temporarily unavailable</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--warn-ink)]/90">
            You can review the platform matrix and its requirements, but new connections and
            status checks will not run until connections are switched on for this workspace.
          </p>
        </div>
      )}

      <div className="mb-7 grid gap-2.5 sm:grid-cols-3">
        <Metric
          label="Connected"
          value={activeCount}
          hint={activeCount === 0 ? "No confirmed grants" : `of ${PLATFORM_LIST.length} networks`}
        />
        <Metric
          label="Publishing enabled"
          value={connections.filter((connection) => connection.capabilities.publish === "supported").length}
          tone={activeCount > 0 ? "accent" : "default"}
          hint="Accounts that can publish right now"
        />
        <Metric
          label="Needs attention"
          value={attentionCount}
          tone={attentionCount > 0 ? "warning" : "default"}
          hint={attentionCount > 0 ? "Pending, expired or errored" : "Nothing waiting on you"}
        />
      </div>

      <div className="mb-8">
        <SectionHeading
          title="Connected accounts"
          description="Connections are scoped to your workspace and never shared between tenants."
          actions={
            connections.length > 0 ? (
              <span className="hidden text-[11px] uppercase tracking-[0.1em] text-muted-foreground sm:inline">
                {activeCount} live · {attentionCount} need attention
              </span>
            ) : undefined
          }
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
              const wa = (connection.metadata ?? {}) as Record<string, unknown>;
              const waText = (key: string) => (typeof wa[key] === "string" ? (wa[key] as string) : "");
              return (
                <article
                  key={connection.id}
                  className="surface group relative flex flex-col overflow-hidden p-4 transition-shadow hover:shadow-[0_18px_40px_-32px_oklch(0_0_0/55%)]"
                >
                  <span
                    className={cn(
                      "absolute inset-x-0 top-0 h-[2px]",
                      connection.status === "active"
                        ? "bg-[var(--success-ink)]/70"
                        : "bg-[var(--warn-ink)]/60",
                    )}
                    aria-hidden
                  />
                  <div className="flex items-start gap-3">
                    <span className="relative shrink-0">
                      <PlatformIcon platform={connection.platform} size={44} className="rounded-xl" />
                      <span
                        className={cn(
                          "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-card",
                          connection.status === "active"
                            ? "bg-[var(--success-ink)]"
                            : "bg-[var(--warn-ink)]",
                        )}
                        aria-hidden
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[14px] font-medium">{spec.label}</p>
                        <StatusBadge status={connection.status} />
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                        {connection.handle
                          ? `@${connection.handle.replace(/^@/, "")}`
                          : connection.displayName || "Handle not reported by the provider"}
                      </p>
                      {connection.status !== "active" && ATTENTION_COPY[connection.status] && (
                        <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--warn-ink)]">
                          {ATTENTION_COPY[connection.status]}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 border-t border-border pt-3 sm:grid-cols-3">
                    <Capability label="Publish" state={connection.capabilities.publish} />
                    <Capability label="Comments" state={connection.capabilities.readComments} />
                    <Capability label="Reply" state={connection.capabilities.reply} />
                  </div>

                  {connection.platform === "whatsapp" && (
                    // WhatsApp is a message, not a feed: the destination is the only
                    // thing worth asking for, so it stays collapsed on an active card
                    // instead of turning the connection into a settings form.
                    <details className="group/wa mt-3 border-t border-border pt-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 truncate">
                          {waText("waRecipient")
                            ? `Sends to +${waText("waRecipient")}`
                            : "No recipient saved yet"}
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          Message settings
                          <ChevronDown
                            className="size-3 transition-transform group-open/wa:rotate-180"
                            aria-hidden
                          />
                        </span>
                      </summary>
                      <form action={saveWhatsAppTarget} className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        <input type="hidden" name="connectionId" value={connection.id} />
                        <label className="block text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground sm:col-span-2">
                          Recipient number
                          <Input
                            name="recipient"
                            type="tel"
                            inputMode="tel"
                            defaultValue={waText("waRecipient")}
                            placeholder="14155551234"
                            className="mt-1 h-8 text-[12px] tracking-normal"
                          />
                        </label>
                        <label className="block text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                          Template name
                          <Input
                            name="templateName"
                            defaultValue={waText("waTemplateName")}
                            placeholder="Optional"
                            className="mt-1 h-8 text-[12px] tracking-normal"
                          />
                        </label>
                        <label className="block text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                          Template language
                          <Input
                            name="templateLanguage"
                            defaultValue={waText("waTemplateLanguage") || "en_US"}
                            placeholder="en_US"
                            className="mt-1 h-8 text-[12px] tracking-normal"
                          />
                        </label>
                        <div className="sm:col-span-2">
                          <Button type="submit" size="sm" variant="outline" className="h-8 px-2.5 text-[11.5px]">
                            Save target
                          </Button>
                        </div>
                      </form>
                    </details>
                  )}

                  {connection.lastError && (
                    <p className="mt-3 rounded-md bg-[var(--danger-soft)] px-2.5 py-2 text-[11.5px] leading-relaxed text-[var(--danger-ink)]">
                      {connection.lastError}
                    </p>
                  )}

                  <div className="mt-auto pt-4" />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <p className="min-w-0 text-[11px] text-muted-foreground">
                      {connection.lastSyncedAt
                        ? `Status checked ${relativeTime(connection.lastSyncedAt)}`
                        : "Status not checked yet"}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {connection.status === "active" ? (
                        <Link
                          href={`/dashboard/publisher?platform=${connection.platform}`}
                          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 px-2.5 text-[11.5px]")}
                        >
                          Compose <ArrowUpRight className="size-3" aria-hidden />
                        </Link>
                      ) : (
                        <form action={connectPlatform}>
                          <input type="hidden" name="platform" value={connection.platform} />
                          <Button type="submit" size="sm" variant="outline" className="h-7 px-2.5 text-[11.5px]">
                            <RefreshCw className="size-3" aria-hidden /> Reconnect
                          </Button>
                        </form>
                      )}
                      <ConfirmForm
                        action={disconnectAccount}
                        fields={{ connectionId: connection.id }}
                        title={`Disconnect ${spec.label}?`}
                        description="SchedulAl revokes the provider grant and stops all publishing and automation for this account. Existing posts and comments remain in your history."
                        confirmLabel="Disconnect"
                        destructive
                        className="inline-flex h-7 items-center rounded-md px-2 text-[11.5px] text-destructive hover:bg-destructive/10"
                      >
                        Disconnect
                      </ConfirmForm>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {available.length > 0 && (
        <div>
          <SectionHeading
            title="Available networks"
            description="Not connected to this workspace yet. Starting a connection opens the network's own consent screen."
          />
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {available.map((platform, index) => {
              const native = platform.key === "threads" || platform.key === "tiktok";
              const nativeReady = isTokenVaultConfigured() && Boolean(
                platform.key === "threads" ? threadsCredentials() : tiktokCredentials(),
              );
              const needsOwnApp = !native && COMPOSIO_NEEDS_OWN_OAUTH.includes(platform.key);
              const ready = native ? nativeReady : !needsOwnApp || authConfigReady[platform.key] === true;
              return (
                <div
                  key={platform.key}
                  className={cn(
                    "flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-foreground/[0.03]",
                    index > 0 && "border-t border-border",
                  )}
                >
                  <PlatformIcon platform={platform.key} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-medium">{platform.label}</p>
                      {!ready ? (
                        <span className="inline-flex items-center rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--warn-ink)]">
                          {native ? "App credentials missing" : "OAuth app needed"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded bg-[var(--success-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--success-ink)]">
                          {native || needsOwnApp ? "Your OAuth app" : "Managed OAuth"}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 hidden truncate text-[11.5px] text-muted-foreground sm:block">
                      {platform.tagline} · {platform.limits.caption.toLocaleString()} characters
                    </p>
                  </div>

                  <div className="hidden sm:block">
                    <CapabilityPill
                      state={platform.capabilities.publish}
                      label={platform.capabilities.publish === "supported" ? "Publishing ready" : "Publishing gated"}
                    />
                  </div>

                  {!ready ? (
                    <Link
                      href={`/dashboard/accounts/connect#connect-${platform.key}`}
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 px-2.5 text-[11.5px]")}
                    >
                      Connect
                    </Link>
                  ) : (
                    <form action={connectPlatform}>
                      <input type="hidden" name="platform" value={platform.key} />
                      <Button type="submit" size="sm" variant="outline" disabled={!isComposioConfigured} className="h-7 px-2.5 text-[11.5px]">
                        Connect
                      </Button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
          {needsSetup.length > 0 && (
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
              Composio has no managed app for{" "}
              {needsSetup.map((platform) => platform.label).join(" or ")}.{" "}
              {needsSetup.length === 1 ? "It needs" : "They need"} an OAuth app you register once in
              the provider&apos;s portal and add as an auth config in Composio; once it is there,
              Connect appears here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
