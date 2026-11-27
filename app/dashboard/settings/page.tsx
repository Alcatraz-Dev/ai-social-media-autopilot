import type { Metadata } from "next";
import Link from "next/link";
import { and, count, eq, sql } from "drizzle-orm";
import {
  ArrowRight,
  CalendarClock,
  Database,
  Image as ImageIcon,
  Mail,
  Share2,
  Sparkles,
} from "lucide-react";
import { db } from "@/db";
import { comments, mediaAssets, postPlatforms, posts, socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { publicConfigStatus, schedulerProvider } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { SETTINGS_LINKS } from "@/components/app-shell/nav-config";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { workspace, user } = await requireWorkspace();
  const status = publicConfigStatus();

  const [postRows, connectionRows, mediaRows, commentRows, scheduledRows] = await Promise.all([
    db.select({ value: count() }).from(posts).where(eq(posts.workspaceId, workspace.id)),
    db
      .select({ value: count() })
      .from(socialConnections)
      .where(eq(socialConnections.workspaceId, workspace.id)),
    db.select({ value: count() }).from(mediaAssets).where(eq(mediaAssets.workspaceId, workspace.id)),
    db.select({ value: count() }).from(comments).where(eq(comments.workspaceId, workspace.id)),
    db
      .select({
        value: count(),
        next: sql<Date | null>`min(${posts.scheduledAt})`,
      })
      .from(postPlatforms)
      .innerJoin(posts, eq(postPlatforms.postId, posts.id))
      .where(
        and(eq(posts.workspaceId, workspace.id), eq(postPlatforms.status, "scheduled")),
      ),
  ]);

  const schedulerConfigured = status.scheduler;
  const schedulerName =
    schedulerProvider === "inngest"
      ? "Inngest"
      : schedulerProvider === "jobs"
        ? "Legacy Jobs"
        : "Not configured";
  const scheduledDeliveries = Number(scheduledRows[0]?.value ?? 0);
  const nextPublish = scheduledRows[0]?.next ?? null;

  const capabilities = [
    {
      key: "ai",
      name: "AI writing",
      description: "Captions, rewrites, hashtags and reply drafts.",
      available: status.ai,
      icon: Sparkles,
    },
    {
      key: "connections",
      name: "Social connections",
      description: "Publishing and inbox actions for your connected accounts.",
      available: status.composio,
      icon: Share2,
    },
    {
      key: "storage",
      name: "Media storage",
      description: "Images and videos attached to your posts.",
      available: status.storage,
      icon: ImageIcon,
    },
    {
      key: "scheduler",
      name: "Background publishing",
      description: "Scheduled posts are dispatched without the app or browser open.",
      available: status.scheduler,
      icon: CalendarClock,
    },
    {
      key: "email",
      name: "Email delivery",
      description: "Password resets and workspace notifications.",
      available: status.email,
      icon: Mail,
    },
    {
      key: "database",
      name: "Workspace data",
      description: "Posts, comments, rules and activity history.",
      available: Boolean(status),
      icon: Database,
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Your account, the AI's boundaries, and what your workspace can do."
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <SectionHeading title="What's available" description="Features enabled for this workspace" />
          <ul className="surface divide-y divide-border">
            {capabilities.map((capability) => {
              const Icon = capability.icon;
              return (
                <li key={capability.key} className="flex items-start gap-3 p-3">
                  <span
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ${
                      capability.available
                        ? "bg-[var(--success-soft)] text-[var(--success-ink)]"
                        : "bg-[var(--warn-soft)] text-[var(--warn-ink)]"
                    }`}
                  >
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[12.5px] font-medium">{capability.name}</p>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${
                          capability.available
                            ? "bg-[var(--success-soft)] text-[var(--success-ink)]"
                            : "bg-[var(--warn-soft)] text-[var(--warn-ink)]"
                        }`}
                      >
                        {capability.available ? "Ready" : "Unavailable"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                      {capability.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          {!status.ai && (
            <p className="mt-3 rounded-lg border border-border bg-card p-3 text-[11px] leading-relaxed text-muted-foreground">
              AI writing is currently unavailable. Compose manually, or contact your workspace
              administrator to turn it on.
            </p>
          )}
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div>
            <SectionHeading title="Preferences" />
            <div className="surface divide-y divide-border">
              {SETTINGS_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium">{link.label}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{link.description}</p>
                  </div>
                  <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              ))}
            </div>
          </div>

          <div className="surface p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="label-caps">Scheduler</p>
              <span
                className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${
                  schedulerConfigured
                    ? "bg-[var(--success-soft)] text-[var(--success-ink)]"
                    : "bg-[var(--warn-soft)] text-[var(--warn-ink)]"
                }`}
              >
                {schedulerConfigured ? "Automatic" : "Off"}
              </span>
            </div>
            <p className="mt-1 text-[13px] font-medium">{schedulerName}</p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
              {schedulerConfigured
                ? "Due posts are dispatched in the background. The calendar shows every provider result."
                : "Scheduled posts will not fire until Inngest is configured."}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2 text-[11.5px]">
              <div>
                <dt className="text-muted-foreground">Queued deliveries</dt>
                <dd className="numeral text-[14px]">{scheduledDeliveries}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Next publish</dt>
                <dd className="numeral text-[12px]">{formatDateTime(nextPublish)}</dd>
              </div>
            </dl>
            {!schedulerConfigured && (
              <p className="mt-2 rounded-md bg-[var(--warn-soft)] px-2 py-1.5 text-[10.5px] leading-relaxed text-[var(--warn-ink)]">
                Add <code className="font-mono">INNGEST_EVENT_KEY</code> and{" "}
                <code className="font-mono">INNGEST_SIGNING_KEY</code> to enable automatic publishing.
              </p>
            )}
            <Link
              href="/dashboard/calendar"
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-ink)] hover:underline"
            >
              Open calendar <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>

          <div className="surface p-3">
            <p className="label-caps">Workspace data</p>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
              <div>
                <dt className="text-muted-foreground">Posts</dt>
                <dd className="numeral text-[14px]">{Number(postRows[0]?.value ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Connections</dt>
                <dd className="numeral text-[14px]">{Number(connectionRows[0]?.value ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Media files</dt>
                <dd className="numeral text-[14px]">{Number(mediaRows[0]?.value ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Comments</dt>
                <dd className="numeral text-[14px]">{Number(commentRows[0]?.value ?? 0)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              {workspace.name} · signed in as {user.email}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
