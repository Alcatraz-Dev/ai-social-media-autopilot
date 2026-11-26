import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { postMedia, postPlatforms, posts, socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { listWorkspaceMedia } from "@/lib/media-library";
import { isJobsConfigured } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { Composer, type ComposerInitial } from "@/components/composer/composer";

export const metadata: Metadata = { title: "Publisher" };
export const dynamic = "force-dynamic";

export default async function PublisherPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string; platform?: string }>;
}) {
  const { workspace } = await requireWorkspace();
  const params = await searchParams;

  const [connectionRows, media] = await Promise.all([
    db
      .select()
      .from(socialConnections)
      .where(
        and(eq(socialConnections.workspaceId, workspace.id), ne(socialConnections.status, "disconnected")),
      )
      .orderBy(desc(socialConnections.createdAt)),
    listWorkspaceMedia(workspace.id, { limit: 24 }),
  ]);

  // A deep link may request a platform: put those connections first.
  const connections = params.platform
    ? [...connectionRows].sort((a, b) =>
        a.platform === params.platform ? -1 : b.platform === params.platform ? 1 : 0,
      )
    : connectionRows;

  let initial: ComposerInitial | undefined;
  if (params.post) {
    const [post] = await db
      .select()
      .from(posts)
      .where(and(eq(posts.id, params.post), eq(posts.workspaceId, workspace.id)))
      .limit(1);

    if (post) {
      const [targets, mediaLinks] = await Promise.all([
        db.select().from(postPlatforms).where(eq(postPlatforms.postId, post.id)),
        db.select().from(postMedia).where(eq(postMedia.postId, post.id)),
      ]);
      initial = {
        id: post.id,
        title: post.title,
        content: post.content,
        scheduledAt: post.scheduledAt ? post.scheduledAt.toISOString() : null,
        targets: targets.map((target) => ({
          platform: target.platform,
          connectionId: target.connectionId,
          caption: target.caption,
        })),
        mediaIds: mediaLinks.map((link) => link.mediaId),
      };
    } else {
      // The id belongs to another workspace or no longer exists: never render
      // a stranger's post, and never pretend the link was valid.
      notFound();
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Create"
        title={initial ? "Edit post" : "Publisher"}
        description="One caption, per-network overrides, and a preview that respects each network's real limits before anything is sent."
      />
      <Composer
        connections={connections.map((connection) => ({
          id: connection.id,
          platform: connection.platform,
          handle: connection.handle,
          displayName: connection.displayName,
          status: connection.status,
        }))}
        media={media}
        initial={initial}
        jobsConfigured={isJobsConfigured}
      />
    </div>
  );
}
