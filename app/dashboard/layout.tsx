import { cookies } from "next/headers";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { comments, notifications, postPlatforms, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { AppShell } from "@/components/app-shell/app-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, workspace } = await requireWorkspace();

  const [notificationRows, inboxRows, scheduledRows, cookieStore] = await Promise.all([
    db
      .select()
      .from(notifications)
      .where(eq(notifications.workspaceId, workspace.id))
      .orderBy(desc(notifications.createdAt))
      .limit(8),
    db
      .select({ value: count() })
      .from(comments)
      .where(and(eq(comments.workspaceId, workspace.id), eq(comments.replyStatus, "none"))),
    db
      .select({ value: count() })
      .from(postPlatforms)
      .innerJoin(posts, eq(postPlatforms.postId, posts.id))
      .where(and(eq(posts.workspaceId, workspace.id), eq(postPlatforms.status, "scheduled"))),
    cookies(),
  ]);

  return (
    <AppShell
      user={{ name: user.name, email: user.email, plan: user.plan ?? "free" }}
      workspaceName={workspace.name}
      counts={{
        inbox: Number(inboxRows[0]?.value ?? 0),
        scheduled: Number(scheduledRows[0]?.value ?? 0),
      }}
      notifications={notificationRows.map((notification) => ({
        id: notification.id,
        title: notification.title,
        body: notification.body,
        href: notification.href,
        readAt: notification.readAt ? notification.readAt.toISOString() : null,
        createdAt: notification.createdAt.toISOString(),
      }))}
      defaultCollapsed={cookieStore.get("socialiq_rail")?.value === "collapsed"}
    >
      {children}
    </AppShell>
  );
}
