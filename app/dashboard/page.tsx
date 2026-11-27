import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  ArrowRight,
  CalendarClock,
  CircleAlert,
  MessageSquare,
  Sparkles,
  Workflow,
} from "lucide-react";
import { db } from "@/db";
import {
  activityLogs,
  automationRules,
  comments,
  postPlatforms,
  posts,
  socialConnections,
} from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import {
  isAiConfigured,
  isComposioConfigured,
  isSchedulerConfigured,
  isStorageConfigured,
} from "@/lib/env";
import { getPlatform } from "@/lib/platforms";
import { formatDateTime, relativeTime, truncate } from "@/lib/format";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { Metric } from "@/components/metric";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { PlatformIcon } from "@/components/platform-badge";
import { Button } from "@/components/ui/button";
import {
  InboxPulse,
  PlatformBars,
  PublishingRhythm,
  StatusDonut,
} from "@/components/charts/overview-signal";
import { PLATFORM_LIST } from "@/lib/platforms";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * HOUR_MS);
}

/** Last 14 days of confirmed publications, keyed by day. */
function buildPublishingRhythm(dailyMap: Map<string, number>) {
  const now = Date.now();
  return Array.from({ length: 14 }, (_, index) => {
    const date = new Date(now - (13 - index) * DAY_MS);
    return {
      label: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date),
      value: dailyMap.get(date.toISOString().slice(0, 10)) ?? 0,
    };
  });
}

export default async function OverviewPage() {
  const { user, workspace } = await requireWorkspace();

  const [
    connections,
    draftRows,
    scheduledRows,
    publishedRows,
    unansweredRows,
    upcomingPosts,
    activity,
    ruleRows,
    recentComments,
  ] = await Promise.all([
    db
      .select()
      .from(socialConnections)
      .where(and(eq(socialConnections.workspaceId, workspace.id), eq(socialConnections.status, "active"))),
    db
      .select({ value: count() })
      .from(posts)
      .where(and(eq(posts.workspaceId, workspace.id), eq(posts.status, "draft"))),
    db
      .select({ value: count() })
      .from(postPlatforms)
      .innerJoin(posts, eq(postPlatforms.postId, posts.id))
      .where(and(eq(posts.workspaceId, workspace.id), eq(postPlatforms.status, "scheduled"))),
    db
      .select({ value: count() })
      .from(postPlatforms)
      .innerJoin(posts, eq(postPlatforms.postId, posts.id))
      .where(and(eq(posts.workspaceId, workspace.id), eq(postPlatforms.status, "published"))),
    db
      .select({ value: count() })
      .from(comments)
      .where(and(eq(comments.workspaceId, workspace.id), eq(comments.replyStatus, "none"))),
    db
      .select()
      .from(posts)
      .where(and(eq(posts.workspaceId, workspace.id), inArray(posts.status, ["scheduled", "draft"])))
      .orderBy(asc(posts.scheduledAt))
      .limit(5),
    db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.workspaceId, workspace.id))
      .orderBy(desc(activityLogs.createdAt))
      .limit(6),
    db
      .select({ value: count() })
      .from(automationRules)
      .where(and(eq(automationRules.workspaceId, workspace.id), eq(automationRules.enabled, true))),
    db
      .select()
      .from(comments)
      .where(and(eq(comments.workspaceId, workspace.id), eq(comments.replyStatus, "none")))
      .orderBy(desc(comments.receivedAt))
      .limit(3),
  ]);

  const upcomingIds = upcomingPosts.map((post) => post.id);
  const targets = upcomingIds.length
    ? await db.select().from(postPlatforms).where(inArray(postPlatforms.postId, upcomingIds))
    : [];

  const [automationExecutionsToday] = await db
    .select({ value: count() })
    .from(activityLogs)
    .where(
      and(
        eq(activityLogs.workspaceId, workspace.id),
        gte(activityLogs.createdAt, hoursAgo(24)),
        eq(activityLogs.type, "automation_reply"),
      ),
    );

  const checklist = [
    { label: "Connect a social account", done: connections.length > 0, href: "/dashboard/accounts/connect" },
    { label: "Turn on AI writing", done: isAiConfigured, href: "/dashboard/settings/ai" },
    { label: "Turn on publishing", done: isComposioConfigured, href: "/dashboard/accounts" },
    { label: "Turn on background publishing", done: isSchedulerConfigured, href: "/dashboard/settings" },
    { label: "Turn on media uploads", done: isStorageConfigured, href: "/dashboard/settings" },
    { label: "Create an automation rule", done: Number(ruleRows[0]?.value ?? 0) > 0, href: "/dashboard/automation" },
  ];
  const remaining = checklist.filter((item) => !item.done);

  const since = hoursAgo(24 * 14);
  const [dailyRows, platformRows, statusRows, sentimentRows, repliedRows, commentTotalRows] =
    await Promise.all([
      db
        .select({
          day: sql<string>`to_char(date_trunc('day', ${postPlatforms.publishedAt}), 'YYYY-MM-DD')`,
          value: count(),
        })
        .from(postPlatforms)
        .innerJoin(posts, eq(postPlatforms.postId, posts.id))
        .where(
          and(
            eq(posts.workspaceId, workspace.id),
            eq(postPlatforms.status, "published"),
            gte(postPlatforms.publishedAt, since),
          ),
        )
        .groupBy(sql`date_trunc('day', ${postPlatforms.publishedAt})`),
      db
        .select({ platform: postPlatforms.platform, status: postPlatforms.status, value: count() })
        .from(postPlatforms)
        .innerJoin(posts, eq(postPlatforms.postId, posts.id))
        .where(
          and(
            eq(posts.workspaceId, workspace.id),
            inArray(postPlatforms.status, ["published", "scheduled"]),
          ),
        )
        .groupBy(postPlatforms.platform, postPlatforms.status),
      db
        .select({ status: posts.status, value: count() })
        .from(posts)
        .where(eq(posts.workspaceId, workspace.id))
        .groupBy(posts.status),
      db
        .select({ sentiment: comments.sentiment, value: count() })
        .from(comments)
        .where(eq(comments.workspaceId, workspace.id))
        .groupBy(comments.sentiment),
      db
        .select({ value: count() })
        .from(comments)
        .where(and(eq(comments.workspaceId, workspace.id), eq(comments.replyStatus, "replied"))),
      db
        .select({ value: count() })
        .from(comments)
        .where(eq(comments.workspaceId, workspace.id)),
    ]);

  const dailyMap = new Map(dailyRows.map((row) => [row.day, Number(row.value)]));
  const rhythm = buildPublishingRhythm(dailyMap);

  const platformTotals = new Map<string, { published: number; scheduled: number }>();
  for (const row of platformRows) {
    const entry = platformTotals.get(row.platform) ?? { published: 0, scheduled: 0 };
    if (row.status === "published") entry.published = Number(row.value);
    if (row.status === "scheduled") entry.scheduled = Number(row.value);
    platformTotals.set(row.platform, entry);
  }
  const platformData = PLATFORM_LIST.map((platform) => ({
    key: platform.key,
    label: platform.label.replace(" Pages", ""),
    ...(platformTotals.get(platform.key) ?? { published: 0, scheduled: 0 }),
  })).sort((a, b) => b.published + b.scheduled - (a.published + a.scheduled));

  const statusCounts = new Map(statusRows.map((row) => [row.status, Number(row.value)]));
  const statusTotal = Array.from(statusCounts.values()).reduce((sum, value) => sum + value, 0);
  const statusData = [
    { key: "published", label: "Published", value: statusCounts.get("published") ?? 0, color: "var(--chart-1)" },
    { key: "scheduled", label: "Scheduled", value: statusCounts.get("scheduled") ?? 0, color: "var(--chart-3)" },
    { key: "draft", label: "Drafts", value: statusCounts.get("draft") ?? 0, color: "var(--chart-5)" },
    {
      key: "attention",
      label: "Failed / partial",
      value: (statusCounts.get("failed") ?? 0) + (statusCounts.get("partial") ?? 0),
      color: "var(--danger-ink)",
    },
  ];

  const sentimentCounts = new Map(sentimentRows.map((row) => [row.sentiment, Number(row.value)]));
  const sentimentData = [
    { key: "positive", label: "Positive", value: sentimentCounts.get("positive") ?? 0, color: "var(--chart-1)" },
    { key: "neutral", label: "Neutral", value: sentimentCounts.get("neutral") ?? 0, color: "var(--chart-2)" },
    { key: "question", label: "Questions", value: sentimentCounts.get("question") ?? 0, color: "var(--chart-3)" },
    { key: "negative", label: "Negative", value: sentimentCounts.get("negative") ?? 0, color: "var(--chart-4)" },
    { key: "spam", label: "Spam", value: sentimentCounts.get("spam") ?? 0, color: "var(--muted-foreground)" },
  ];
  const commentTotal = Number(commentTotalRows[0]?.value ?? 0);
  const repliedCount = Number(repliedRows[0]?.value ?? 0);
  const replyRate = commentTotal > 0 ? Math.round((repliedCount / commentTotal) * 100) : 0;

  return (
    <div>
      <PageHeader
        eyebrow={workspace.name}
        title={`Good to see you, ${user.name.split(" ")[0] || "there"}.`}
        description="What is queued, what the networks confirmed, and what is waiting for your judgement."
        actions={
          <>
            <Link href="/dashboard/studio">
              <Button variant="outline" size="lg">
                <Sparkles className="size-3.5" aria-hidden /> Open studio
              </Button>
            </Link>
            <Link href="/dashboard/publisher">
              <Button size="lg">
                New post <ArrowRight className="size-3.5" aria-hidden />
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Active accounts"
          value={connections.length}
          hint={
            connections.length === 0
              ? "No channel connected yet"
              : connections.map((connection) => getPlatform(connection.platform)?.label ?? connection.platform).join(" · ")
          }
        />
        <Metric
          label="Scheduled"
          value={Number(scheduledRows[0]?.value ?? 0)}
          tone="accent"
          hint="Platform deliveries waiting in the queue"
        />
        <Metric
          label="Published"
          value={Number(publishedRows[0]?.value ?? 0)}
          hint="Confirmed by the provider, not assumed"
        />
        <Metric
          label="Drafts"
          value={Number(draftRows[0]?.value ?? 0)}
          hint="Unpublished work in the composer"
        />
      </div>

      <div className="mt-6">
        <SectionHeading
          title="Signals"
          description="Delivery, pipeline and conversation health — measured, not estimated"
          actions={
            <Link href="/dashboard/analytics" className="text-[11.5px] text-muted-foreground hover:text-foreground">
              Full analytics →
            </Link>
          }
        />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <PublishingRhythm data={rhythm} />
          <StatusDonut data={statusData} total={statusTotal} />
          <PlatformBars data={platformData} />
          <InboxPulse
            sentiment={sentimentData}
            replyRate={replyRate}
            replied={repliedCount}
            unanswered={Number(unansweredRows[0]?.value ?? 0)}
          />
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <section className="lg:col-span-8">
          <SectionHeading
            title="The queue"
            description="Drafts and scheduled posts, soonest first"
            actions={
              <Link href="/dashboard/calendar" className="text-[11.5px] text-muted-foreground hover:text-foreground">
                Calendar →
              </Link>
            }
          />
          {upcomingPosts.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Nothing queued"
              description="Compose a post and schedule it — SOCIALIQ hands execution to background jobs, so it publishes whether or not this tab is open."
              action={
                <Link href="/dashboard/publisher">
                  <Button size="sm">Write the first post</Button>
                </Link>
              }
              compact
            />
          ) : (
            <div className="surface overflow-hidden">
              <ul className="divide-y divide-border">
                {upcomingPosts.map((post) => {
                  const postTargets = targets.filter((target) => target.postId === post.id);
                  return (
                    <li key={post.id}>
                      <Link
                        href={`/dashboard/publisher?post=${post.id}`}
                        className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                      >
                        <div className="mt-0.5 flex -space-x-1.5">
                          {postTargets.slice(0, 3).map((target) => (
                            <PlatformIcon
                              key={target.id}
                              platform={target.platform}
                              size={24}
                              className="ring-2 ring-card"
                            />
                          ))}
                          {postTargets.length === 0 && (
                            <span className="flex size-6 items-center justify-center rounded-md bg-muted text-[10px] text-muted-foreground">
                              —
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium">
                            {post.title || truncate(post.content, 70) || "Untitled post"}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                            {post.scheduledAt ? formatDateTime(post.scheduledAt) : "No schedule set"} ·{" "}
                            {postTargets.length} target{postTargets.length === 1 ? "" : "s"}
                          </p>
                        </div>
                        <StatusBadge status={post.status} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="mt-6">
            <SectionHeading
              title="Recent activity"
              description="A factual log of what SOCIALIQ did"
              actions={
                <Link href="/dashboard/analytics" className="text-[11.5px] text-muted-foreground hover:text-foreground">
                  Analytics →
                </Link>
              }
            />
            {activity.length === 0 ? (
              <EmptyState
                icon={CircleAlert}
                title="No activity yet"
                description="Publishing results, connection changes and automation actions are recorded here as they happen."
                compact
              />
            ) : (
              <ol className="surface divide-y divide-border">
                {activity.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 px-4 py-2.5">
                    <span className="mt-[6px] size-1.5 shrink-0 rounded-full bg-[var(--accent-ink)]/60" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] leading-snug">{entry.message}</p>
                      <p className="mt-0.5 text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
                        {entry.type.replace(/_/g, " ")} · {relativeTime(entry.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        <aside className="space-y-4 lg:col-span-4">
          <div className="surface p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="label-caps">Automation</p>
                <p className="mt-1.5 text-[14px] font-medium">
                  {workspace.automationsPaused
                    ? "Paused"
                    : `${Number(ruleRows[0]?.value ?? 0)} active rule${
                        Number(ruleRows[0]?.value ?? 0) === 1 ? "" : "s"
                      }`}
                </p>
              </div>
              <Workflow className="size-4 text-[var(--accent-ink)]" aria-hidden />
            </div>
            <dl className="mt-3 space-y-2 border-t border-border pt-3 text-[11.5px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Replies sent (24h)</dt>
                <dd className="numeral">{Number(automationExecutionsToday?.value ?? 0)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Unanswered comments</dt>
                <dd className="numeral">{Number(unansweredRows[0]?.value ?? 0)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Approval required</dt>
                <dd>{workspace.automationsPaused ? "—" : "By default"}</dd>
              </div>
            </dl>
            <Link
              href="/dashboard/automation"
              className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-ink)] hover:underline"
            >
              Open automation <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>

          <div className="surface p-4">
            <div className="flex items-start justify-between">
              <p className="label-caps">Inbox</p>
              <MessageSquare className="size-4 text-muted-foreground" aria-hidden />
            </div>
            {recentComments.length === 0 ? (
              <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
                No comments yet. Sync a connected account from the inbox once a channel is active.
              </p>
            ) : (
              <ul className="mt-2 space-y-2.5">
                {recentComments.map((comment) => (
                  <li key={comment.id} className="border-b border-border pb-2.5 last:border-0 last:pb-0">
                    <div className="flex items-center gap-1.5">
                      <PlatformIcon platform={comment.platform} size={16} />
                      <p className="truncate text-[11.5px] font-medium">
                        {comment.authorName || "Unknown author"}
                      </p>
                      <StatusBadge status={comment.sentiment} className="ml-auto" />
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
                      {comment.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/dashboard/inbox"
              className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-ink)] hover:underline"
            >
              Open inbox <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>

          {remaining.length > 0 && (
            <div className="surface p-4">
              <p className="label-caps">Setup</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                {remaining.length} item{remaining.length === 1 ? "" : "s"} still need configuration
                before the full pipeline is live.
              </p>
              <ul className="mt-2.5 space-y-1.5">
                {remaining.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="flex items-center justify-between gap-2 rounded-md px-1 py-1 text-[11.5px] hover:bg-muted"
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full border border-muted-foreground/60" aria-hidden />
                        {item.label}
                      </span>
                      <ArrowRight className="size-3 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
