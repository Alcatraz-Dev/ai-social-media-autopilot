import "server-only";

import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  mediaAssets,
  notifications,
  postMedia,
  postPlatforms,
  posts,
  publicationAttempts,
  socialConnections,
} from "@/db/schema";
import { getPlatform, type Platform } from "@/lib/platforms";
import { executeTool, extractProviderId, ComposioError } from "@/lib/composio";
import { signedObjectUrl } from "@/lib/storage";
import { isComposioConfigured } from "@/lib/env";

export interface PublishOutcome {
  targetId: string;
  platform: string;
  ok: boolean;
  providerRef?: string;
  error?: string;
}

const PUBLIC_URL_PLATFORMS: Platform[] = ["instagram", "facebook", "tiktok", "youtube", "linkedin", "threads"];

function buildArguments(params: {
  platform: Platform;
  caption: string;
  title: string;
  media: Array<{ mimeType: string; url: string }>;
}): Record<string, unknown> {
  const { platform, caption, title, media } = params;
  const image = media.find((item) => item.mimeType.startsWith("image/"));
  const video = media.find((item) => item.mimeType.startsWith("video/"));
  const images = media.filter((item) => item.mimeType.startsWith("image/"));

  switch (platform) {
    case "instagram":
      if (video) {
        return { caption, video_url: video.url, media_type: "VIDEO" };
      }
      if (images.length > 1) {
        return {
          caption,
          media_type: "CAROUSEL",
          children: images.map((item) => item.url),
          image_urls: images.map((item) => item.url),
        };
      }
      return { caption, image_url: image?.url, media_type: "IMAGE" };
    case "facebook":
      return {
        message: caption,
        ...(image ? { url: image.url, image_url: image.url } : {}),
        ...(video ? { video_url: video.url, media_type: "VIDEO" } : {}),
      };
    case "tiktok":
      return {
        post_info: { title: caption.slice(0, 2200), privacy_level: "SELF_ONLY" },
        source_info: { source: "PULL_FROM_URL", video_url: video?.url },
        video_url: video?.url,
      };
    case "youtube":
      return {
        title: (title || caption.split("\n")[0] || "Untitled").slice(0, 100),
        description: caption,
        video_url: video?.url,
        privacyStatus: "private",
        privacy_status: "private",
      };
    case "linkedin":
      return {
        commentary: caption,
        visibility: "PUBLIC",
        ...(image ? { image_url: image.url } : {}),
        ...(video ? { video_url: video.url } : {}),
      };
    case "threads":
      return {
        text: caption,
        ...(image ? { image_url: image.url } : {}),
        ...(video ? { video_url: video.url } : {}),
      };
    default:
      return { caption };
  }
}

async function collectMedia(postId: string) {
  const rows = await db
    .select({
      mimeType: mediaAssets.mimeType,
      storageKey: mediaAssets.storageKey,
      driver: mediaAssets.storageDriver,
    })
    .from(postMedia)
    .innerJoin(mediaAssets, eq(postMedia.mediaId, mediaAssets.id))
    .where(eq(postMedia.postId, postId))
    .orderBy(postMedia.position);

  return Promise.all(
    rows.map(async (row) => ({
      mimeType: row.mimeType,
      url: await signedObjectUrl(row.storageKey, row.driver as "s3" | "local"),
    })),
  );
}

/** Publishes one platform target exactly once. */
export async function publishTarget(targetId: string): Promise<PublishOutcome> {
  const [target] = await db
    .select()
    .from(postPlatforms)
    .where(eq(postPlatforms.id, targetId))
    .limit(1);

  if (!target) {
    return { targetId, platform: "unknown", ok: false, error: "Post target not found." };
  }

  const spec = getPlatform(target.platform);
  if (!spec) {
    return { targetId, platform: target.platform, ok: false, error: "Unsupported platform." };
  }

  const [post] = await db.select().from(posts).where(eq(posts.id, target.postId)).limit(1);
  if (!post) {
    return { targetId, platform: target.platform, ok: false, error: "Post not found." };
  }

  const [connection] = target.connectionId
    ? await db
        .select()
        .from(socialConnections)
        .where(eq(socialConnections.id, target.connectionId))
        .limit(1)
    : [];

  const fail = async (message: string): Promise<PublishOutcome> => {
    await db
      .update(postPlatforms)
      .set({ status: "failed", error: message, updatedAt: new Date() })
      .where(eq(postPlatforms.id, target.id));
    await db.insert(publicationAttempts).values({
      postPlatformId: target.id,
      attempt: 1,
      status: "failed",
      error: message,
    });
    await db.insert(notifications).values({
      workspaceId: post.workspaceId,
      userId: post.authorId,
      type: "publish_failed",
      title: `${spec.label} publish failed`,
      body: message,
      href: "/dashboard/publisher",
    });
    await db.insert(activityLogs).values({
      workspaceId: post.workspaceId,
      actorId: post.authorId,
      type: "publish_failed",
      message: `Could not publish to ${spec.label}: ${message}`,
    });
    return { targetId, platform: target.platform, ok: false, error: message };
  };

  if (spec.capabilities.publish === "unsupported") {
    return fail(`${spec.label} publishing is not available through a supported API.`);
  }
  if (!connection || connection.status !== "active") {
    return fail(
      `No active ${spec.label} connection. Reconnect the account before publishing, then retry from the calendar.`,
    );
  }
  if (!isComposioConfigured) {
    return fail(
      "Composio is not configured (COMPOSIO_API_KEY missing), so nothing was sent to the provider.",
    );
  }

  const media = await collectMedia(post.id);
  if (PUBLIC_URL_PLATFORMS.includes(spec.key) && media.length > 0) {
    const needsPublic = media.some((item) => item.url.includes("localhost") || item.url.includes("127.0.0.1"));
    if (needsPublic) {
      return fail(
        "Media is served from localhost, which the provider cannot fetch. Use CloudHike Storage or a public app URL, then retry.",
      );
    }
  }
  if (["instagram", "tiktok", "youtube"].includes(spec.key) && media.length === 0) {
    return fail(`${spec.label} requires a media attachment for this post type.`);
  }

  const args = buildArguments({
    platform: spec.key,
    caption: target.caption || post.content,
    title: post.title,
    media,
  });

  let result;
  try {
    result = await executeTool(spec.actions.publish, {
      userId: connection.composioUserId ?? post.authorId,
      connectedAccountId: connection.composioAccountId,
      args,
    });
  } catch (error) {
    const message =
      error instanceof ComposioError
        ? error.message
        : error instanceof Error
          ? error.message
          : "The provider request failed.";
    return fail(message);
  }

  if (!result.successful) {
    return fail(result.error ?? "The provider did not confirm the publish.");
  }

  const providerRef = extractProviderId(result.data);
  const permalink =
    (result.data as { permalink?: string; url?: string } | null)?.permalink ??
    (result.data as { url?: string } | null)?.url ??
    null;

  await db
    .update(postPlatforms)
    .set({
      status: "published",
      error: null,
      externalPostId: providerRef,
      permalink,
      publishedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(postPlatforms.id, target.id));

  await db.insert(publicationAttempts).values({
    postPlatformId: target.id,
    attempt: 1,
    status: "success",
    providerRef,
  });

  await db.insert(activityLogs).values({
    workspaceId: post.workspaceId,
    actorId: post.authorId,
    type: "published",
    message: `Published to ${spec.label}${providerRef ? ` (${providerRef})` : ""}.`,
    metadata: { platform: spec.key },
  });

  return { targetId, platform: target.platform, ok: true, providerRef: providerRef ?? undefined };
}

/** Recomputes the parent post status from its targets. */
export async function reconcilePostStatus(postId: string) {
  const targets = await db
    .select({ status: postPlatforms.status })
    .from(postPlatforms)
    .where(eq(postPlatforms.postId, postId));

  if (targets.length === 0) return;
  const statuses = targets.map((target) => target.status);
  const published = statuses.filter((status) => status === "published").length;
  const failed = statuses.filter((status) => status === "failed").length;
  const pending = statuses.filter((status) => status === "scheduled" || status === "publishing").length;

  let next: string;
  if (published === statuses.length) next = "published";
  else if (published > 0 && failed + pending === 0) next = "partial";
  else if (published > 0) next = "partial";
  else if (failed > 0 && pending === 0) next = "failed";
  else if (pending > 0) next = "scheduled";
  else next = "draft";

  await db.update(posts).set({ status: next, updatedAt: new Date() }).where(eq(posts.id, postId));
}

/** Claims and publishes every target that is due for this workspace. */
export async function dispatchDuePublications(workspaceId: string) {
  const now = new Date();
  const due = await db
    .select({ id: postPlatforms.id })
    .from(postPlatforms)
    .innerJoin(posts, eq(postPlatforms.postId, posts.id))
    .where(
      and(
        eq(posts.workspaceId, workspaceId),
        eq(postPlatforms.status, "scheduled"),
        lte(posts.scheduledAt, now),
        inArray(posts.status, ["scheduled", "partial"]),
      ),
    )
    .limit(25);

  const outcomes: PublishOutcome[] = [];
  for (const target of due) {
    // Atomic claim prevents double publishing if two workers race.
    const claimed = await db.execute(sql`
      update ${postPlatforms}
      set status = 'publishing', updated_at = now()
      where id = ${target.id} and status = 'scheduled'
      returning id
    `);
    const rows = claimedRows(claimed);
    if (rows.length === 0) continue;

    const outcome = await publishTarget(target.id);
    outcomes.push(outcome);
    const [row] = await db
      .select({ postId: postPlatforms.postId })
      .from(postPlatforms)
      .where(eq(postPlatforms.id, target.id))
      .limit(1);
    if (row) await reconcilePostStatus(row.postId);
  }

  return {
    claimed: due.length,
    published: outcomes.filter((outcome) => outcome.ok).length,
    failed: outcomes.filter((outcome) => !outcome.ok).length,
    outcomes,
  };
}

/** Publishes every queued target of a single post. */
/**
 * Drizzle's postgres-js driver returns the row array directly; other drivers
 * wrap rows in `{ rows }`. Reading only one shape makes a successful atomic
 * claim look like a no-op, so the target stays `publishing` and never sends.
 */
function claimedRows(result: unknown): Array<{ id?: string }> {
  if (Array.isArray(result)) return result as Array<{ id?: string }>;
  const rows = (result as { rows?: unknown[] } | null)?.rows;
  return Array.isArray(rows) ? (rows as Array<{ id?: string }>) : [];
}

export async function publishQueuedPost(postId: string) {
  const due = await db
    .select({ id: postPlatforms.id })
    .from(postPlatforms)
    .where(and(eq(postPlatforms.postId, postId), inArray(postPlatforms.status, ["scheduled", "publishing"])));

  const outcomes: PublishOutcome[] = [];
  for (const target of due) {
    const claimed = await db.execute(sql`
      update ${postPlatforms}
      set status = 'publishing', updated_at = now()
      where id = ${target.id} and status in ('scheduled', 'publishing')
      returning id
    `);
    const rows = claimedRows(claimed);
    if (rows.length === 0) continue;
    outcomes.push(await publishTarget(target.id));
  }

  await reconcilePostStatus(postId);
  return {
    published: outcomes.filter((outcome) => outcome.ok).length,
    failed: outcomes.filter((outcome) => !outcome.ok).length,
    outcomes,
  };
}

/** Global sweep used by the scheduled dispatcher. */
export async function dispatchAllDue(limit = 200) {
  const due = await db
    .select({ id: postPlatforms.id, postId: postPlatforms.postId })
    .from(postPlatforms)
    .innerJoin(posts, eq(postPlatforms.postId, posts.id))
    .where(and(eq(postPlatforms.status, "scheduled"), lte(posts.scheduledAt, new Date())))
    .limit(limit);

  const postIds = [...new Set(due.map((row) => row.postId))];
  let published = 0;
  let failed = 0;

  for (const postId of postIds) {
    const claimed = await db.execute(sql`
      update ${postPlatforms}
      set status = 'publishing', updated_at = now()
      where post_id = ${postId} and status = 'scheduled'
      returning id
    `);
    const rows = claimedRows(claimed);
    for (const row of rows) {
      const id = (row as { id: string }).id;
      const outcome = await publishTarget(id);
      if (outcome.ok) published += 1;
      else failed += 1;
    }
    await reconcilePostStatus(postId);
  }

  return { posts: postIds.length, published, failed };
}

/** Queues a post immediately, then hands execution to CloudHike Jobs. */
export async function markPostScheduled(postId: string) {
  await db.update(posts).set({ status: "scheduled", updatedAt: new Date() }).where(eq(posts.id, postId));
  await db
    .update(postPlatforms)
    .set({ status: "scheduled", error: null, updatedAt: new Date() })
    .where(and(eq(postPlatforms.postId, postId), inArray(postPlatforms.status, ["draft", "failed"])));
}
