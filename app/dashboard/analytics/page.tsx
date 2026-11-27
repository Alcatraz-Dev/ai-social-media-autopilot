import type { Metadata } from "next";
import Link from "next/link";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { BarChart3, CircleSlash, Info } from "lucide-react";
import { db } from "@/db";
import {
  analyticsSnapshots,
  commentReplies,
  comments,
  postPlatforms,
  posts,
} from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { aiUsageThisMonth } from "@/lib/ai";
import { isAiConfigured } from "@/lib/env";
import { PLATFORM_LIST, getPlatform } from "@/lib/platforms";
import { formatNumber } from "@/lib/format";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { Metric } from "@/components/metric";
import { PlatformIcon } from "@/components/platform-badge";
import { EmptyState } from "@/components/empty-state";
import { ActivityChart, type ChartPoint } from "@/components/charts/activity-chart";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

const SENTIMENTS = ["positive", "neutral", "question", "negative", "spam"] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number) {
  return new Date(Date.now() - days * DAY_MS);
}

function buildDailySeries(dailyMap: Map<string, number>): ChartPoint[] {
  return Array.from({ length: 14 }, (_, index) => {
    const date = new Date(Date.now() - (13 - index) * DAY_MS);
    const key = date.toISOString().slice(0, 10);
    return {
      label: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date),
      value: dailyMap.get(key) ?? 0,
    };
  });
}

export default async function AnalyticsPage() {
  const { workspace } = await requireWorkspace();
  const since = daysAgo(14);

  const [
    publishedByPlatform,
    publishedTotal,
    commentRows,
    commentRowsByPlatform,
    replyRows,
    likeRows,
    failureRows,
    dailyRows,
    snapshotRows,
    usage,
  ] = await Promise.all([
    db
      .select({ platform: postPlatforms.platform, value: count() })
      .from(postPlatforms)
      .innerJoin(posts, eq(postPlatforms.postId, posts.id))
      .where(and(eq(posts.workspaceId, workspace.id), eq(postPlatforms.status, "published")))
      .groupBy(postPlatforms.platform),
    db
      .select({ value: count() })
      .from(postPlatforms)
      .innerJoin(posts, eq(postPlatforms.postId, posts.id))
      .where(and(eq(posts.workspaceId, workspace.id), eq(postPlatforms.status, "published"))),
    db
      .select({ sentiment: comments.sentiment, value: count() })
      .from(comments)
      .where(eq(comments.workspaceId, workspace.id))
      .groupBy(comments.sentiment),
    db
      .select({ platform: comments.platform, value: count() })
      .from(comments)
      .where(eq(comments.workspaceId, workspace.id))
      .groupBy(comments.platform),
    db
      .select({ value: count() })
      .from(commentReplies)
      .where(and(eq(commentReplies.workspaceId, workspace.id), eq(commentReplies.status, "sent"))),
    db
      .select({ value: count() })
      .from(comments)
      .where(and(eq(comments.workspaceId, workspace.id), eq(comments.likeStatus, "liked"))),
    db
      .select({ value: count() })
      .from(postPlatforms)
      .innerJoin(posts, eq(postPlatforms.postId, posts.id))
      .where(and(eq(posts.workspaceId, workspace.id), eq(postPlatforms.status, "failed"))),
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
      .groupBy(sql`date_trunc('day', ${postPlatforms.publishedAt})`)
      .orderBy(sql`date_trunc('day', ${postPlatforms.publishedAt})`),
    db
      .select({ value: count() })
      .from(analyticsSnapshots)
      .where(eq(analyticsSnapshots.workspaceId, workspace.id)),
    aiUsageThisMonth(workspace.id),
  ]);

  const dailyMap = new Map(dailyRows.map((row) => [row.day, Number(row.value)]));
  const chartData = buildDailySeries(dailyMap);

  const commentsByPlatform = new Map(
    commentRowsByPlatform.map((row) => [row.platform, Number(row.value)]),
  );
  const sentimentMap = new Map(commentRows.map((row) => [row.sentiment, Number(row.value)]));
  const totalComments = commentRows.reduce((sum, row) => sum + Number(row.value), 0);
  const platformCounts = new Map(
    publishedByPlatform.map((row) => [row.platform, Number(row.value)]),
  );
  const maxPlatform = Math.max(1, ...platformCounts.values());

  return (
    <div>
      <PageHeader
        eyebrow="Measure"
        title="Analytics"
        description="Only what we can prove: provider-confirmed publications, stored comments, confirmed replies and likes. Reach and impressions are marked unavailable unless a provider insights integration is connected."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Confirmed publications"
          value={formatNumber(Number(publishedTotal[0]?.value ?? 0))}
          hint="A platform target marked published"
        />
        <Metric
          label="Comments stored"
          value={formatNumber(totalComments)}
          hint="Synced from provider APIs"
        />
        <Metric
          label="Replies confirmed"
          value={formatNumber(Number(replyRows[0]?.value ?? 0))}
          hint="Provider accepted the reply"
        />
        <Metric
          label="Likes confirmed"
          value={formatNumber(Number(likeRows[0]?.value ?? 0))}
          tone="accent"
          hint="Only where a like API exists"
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <section className="surface p-4 lg:col-span-7">
          <SectionHeading title="Publications" description="Last 14 days, confirmed only" />
          {Number(publishedTotal[0]?.value ?? 0) === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No confirmed publications yet"
              description="The chart fills in as posts are accepted by their networks. SchedulAl does not seed sample data."
              compact
            />
          ) : (
            <ActivityChart data={chartData} />
          )}
        </section>

        <section className="surface p-4 lg:col-span-5">
          <SectionHeading title="Platform comparison" description="Confirmed publications by network" />
          <ul className="space-y-2.5">
            {PLATFORM_LIST.map((platform) => {
              const value = platformCounts.get(platform.key) ?? 0;
              return (
                <li key={platform.key}>
                  <div className="flex items-center gap-2">
                    <PlatformIcon platform={platform.key} size={18} />
                    <span className="text-[11.5px] font-medium">{platform.label}</span>
                    <span className="ml-auto numeral text-[11.5px] text-muted-foreground">{value}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-[var(--chart-1)]"
                      style={{ width: `${(value / maxPlatform) * 100}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="surface self-start p-4 lg:col-span-5">
          <SectionHeading title="Comment sentiment" description="Classified comments" />
          {totalComments === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
              <p className="text-[12px] font-medium">No comments stored yet</p>
              <p className="mx-auto mt-1 max-w-[15rem] text-[11px] leading-relaxed text-muted-foreground">
                Sentiment appears once comments are synced from a connected account.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {SENTIMENTS.map((sentiment) => {
                const value = sentimentMap.get(sentiment) ?? 0;
                const share = totalComments ? Math.round((value / totalComments) * 100) : 0;
                return (
                  <li key={sentiment} className="flex items-center gap-2">
                    <span className="w-16 text-[11px] capitalize text-muted-foreground">{sentiment}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-[var(--accent-ink)]/70"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-[11px] numeral">{value}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="surface self-start p-4 lg:col-span-7">
          <SectionHeading title="Provider insights" description="Where numbers come from" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border">
                  {["Network", "Posts", "Comments", "Views / reach"].map((heading) => (
                    <th
                      key={heading}
                      className="py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PLATFORM_LIST.map((platform) => (
                  <tr key={platform.key} className="border-b border-border/60 last:border-0">
                    <td className="py-2">
                      <span className="flex items-center gap-1.5 text-[11.5px]">
                        <PlatformIcon platform={platform.key} size={16} />
                        {platform.label}
                      </span>
                    </td>
                    <td className="py-2 text-[11.5px] numeral">{platformCounts.get(platform.key) ?? 0}</td>
                    <td className="py-2 text-[11.5px] numeral">
                      {commentsByPlatform.get(platform.key) ?? 0}
                    </td>
                    <td className="py-2">
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
                        <CircleSlash className="size-3" aria-hidden /> Not collected
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <p>
              Views, reach, impressions and follower counts require each network&apos;s insights scope
              and are not part of this build. Stored snapshots: {Number(snapshotRows[0]?.value ?? 0)}.
              Failed publications recorded: {Number(failureRows[0]?.value ?? 0)}.
            </p>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="surface p-4">
          <p className="label-caps">AI usage · last 30 days</p>
          {isAiConfigured ? (
            <dl className="mt-2 grid grid-cols-3 gap-2 text-[11.5px]">
              <div>
                <dt className="text-muted-foreground">Calls</dt>
                <dd className="numeral text-[14px]">{formatNumber(usage.totals.calls)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Prompt tokens</dt>
                <dd className="numeral text-[14px]">{formatNumber(usage.totals.prompt)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Completion tokens</dt>
                <dd className="numeral text-[14px]">{formatNumber(usage.totals.completion)}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
              AI is not configured, so there is no usage.{" "}
              <Link href="/dashboard/settings/ai" className="underline underline-offset-2">
                Configure a model
              </Link>
              .
            </p>
          )}
        </div>
        <div className="surface p-4">
          <p className="label-caps">Provider coverage</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
            Publishing, comment read, reply and like availability differ per network and per approval
            state. The accounts page shows the live capability set for each connection rather than a
            generic promise.
          </p>
          <Link
            href="/dashboard/accounts"
            className="mt-2 inline-block text-[11.5px] font-medium text-[var(--accent-ink)] hover:underline"
          >
            Review connections →
          </Link>
        </div>
      </div>

      <p className="mt-4 text-[10.5px] leading-relaxed text-muted-foreground">
        Platform availability reference:{" "}
        {PLATFORM_LIST.map((platform) => `${platform.label} (${getPlatform(platform.key)?.organization})`).join(" · ")}.
      </p>
    </div>
  );
}
