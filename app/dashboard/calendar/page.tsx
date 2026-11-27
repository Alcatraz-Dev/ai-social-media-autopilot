import type { Metadata } from "next";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { postPlatforms, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isSchedulerConfigured } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { CalendarBoard, type CalendarPost } from "./calendar-client";

export const metadata: Metadata = { title: "Calendar" };
export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const { workspace } = await requireWorkspace();

  const rows = await db
    .select()
    .from(posts)
    .where(eq(posts.workspaceId, workspace.id))
    .orderBy(desc(posts.createdAt))
    .limit(240);

  const visibleIds = new Set(rows.map((post) => post.id));
  const targets = rows.length
    ? await db.select().from(postPlatforms).where(inArray(postPlatforms.postId, rows.map((post) => post.id)))
    : [];

  const byPost = new Map<string, CalendarPost["targets"]>();
  for (const target of targets) {
    if (!visibleIds.has(target.postId)) continue;
    const list = byPost.get(target.postId) ?? [];
    list.push({
      id: target.id,
      platform: target.platform,
      status: target.status,
      error: target.error,
      permalink: target.permalink,
    });
    byPost.set(target.postId, list);
  }

  const calendarPosts: CalendarPost[] = rows.map((post) => ({
    id: post.id,
    title: post.title,
    excerpt: post.content.slice(0, 220),
    status: post.status,
    scheduledAt: post.scheduledAt ? post.scheduledAt.toISOString() : null,
    createdAt: post.createdAt.toISOString(),
    targets: byPost.get(post.id) ?? [],
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Create"
        title="Publishing calendar"
        description="Every draft, scheduled delivery and provider-confirmed publication. Drag to reschedule; the change is written to PostgreSQL and re-queued."
      />
      <CalendarBoard posts={calendarPosts} schedulerConfigured={isSchedulerConfigured} />
    </div>
  );
}
