import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { mediaAssets, postMedia, postPlatforms, posts, socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { listWorkspaceMedia } from "@/lib/media-library";
import { isSchedulerConfigured } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { Composer, type ComposerInitial } from "@/components/composer/composer";

export const metadata: Metadata = { title: "Publisher" };
export const dynamic = "force-dynamic";

export default async function PublisherPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string; platform?: string; media?: string }>;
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

  // A studio export links here with ?media=<id> so the composer opens with the
  // rendered asset already attached to a new post.
  if (!initial && params.media) {
    const [asset] = await db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, params.media), eq(mediaAssets.workspaceId, workspace.id)))
      .limit(1);
    if (asset) {
      initial = {
        id: "",
        title: "",
        content: "",
        scheduledAt: null,
        targets: [],
        mediaIds: [asset.id],
      };
    }
  }

  const activeConnections = connections.filter((connection) => connection.status === "active").length;
  const steps = [
    {
      step: "1",
      label: "Choose channels",
      value: `${activeConnections} ready`,
      hint: connections.length === 0 ? "Connect an account first" : "Only active grants can publish",
    },
    {
      step: "2",
      label: "Write once",
      value: "Master caption",
      hint: "Override only where a network differs",
    },
    {
      step: "3",
      label: "Attach media",
      value: `${media.length} in library`,
      hint: "Images and video are checked per network",
    },
    {
      step: "4",
      label: "Schedule or send",
      value: isSchedulerConfigured ? "Automatic" : "Not scheduled",
      hint: isSchedulerConfigured
        ? "The background scheduler publishes unattended"
        : "Add Inngest keys to publish unattended",
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Create"
        title={initial?.id ? "Edit post" : "Publisher"}
        description="One caption, per-network overrides, and a preview that respects each network's real limits before anything is sent."
      />
      <ol className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((entry) => (
          <li key={entry.step} className="surface flex items-start gap-2.5 p-3">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[10.5px] font-medium numeral text-muted-foreground">
              {entry.step}
            </span>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium leading-tight">{entry.label}</p>
              <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">{entry.value}</p>
              <p className="mt-1 text-[10px] leading-snug text-muted-foreground/80">{entry.hint}</p>
            </div>
          </li>
        ))}
      </ol>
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
        schedulerConfigured={isSchedulerConfigured}
      />
    </div>
  );
}
