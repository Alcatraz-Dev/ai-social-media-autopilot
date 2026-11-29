"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  mediaAssets,
  postMedia,
  postPlatforms,
  posts,
  socialConnections,
} from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { getPlatform, validateCaption, isPlatform, type Platform } from "@/lib/platforms";
import { dispatchJob } from "@/lib/jobs";
import { inngest } from "@/inngest/client";
import { isInngestConfigured, isJobsConfigured } from "@/lib/env";
import { publishQueuedPost } from "@/lib/publishing";

const payloadSchema = z.object({
  postId: z.string().uuid().optional(),
  title: z.string().max(140).default(""),
  content: z.string().max(63206).default(""),
  captions: z.record(z.string(), z.string()).default({}),
  connectionIds: z.array(z.string().uuid()).max(12).default([]),
  mediaIds: z.array(z.string().uuid()).max(10).default([]),
  scheduledAt: z.string().nullable().optional(),
  mode: z.enum(["draft", "schedule", "now"]),
});

export type SavePostResult =
  | {
      ok: true;
      postId: string;
      mode: "draft" | "schedule" | "now";
      message: string;
      warnings: string[];
      outcomes?: Array<{ platform: string; ok: boolean; error?: string }>;
    }
  | { ok: false; error: string; details?: string[] };

export async function savePost(input: unknown): Promise<SavePostResult> {
  const parsed = payloadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "The post is incomplete." };
  }

  const { user, workspace } = await requireWorkspace();
  const data = parsed.data;
  const warnings: string[] = [];

  // A draft can be saved before any channel is chosen (or connected at all), so
  // the lookup is skipped rather than asking SQL for an empty IN list.
  const connections =
    data.connectionIds.length > 0
      ? await db
          .select()
          .from(socialConnections)
          .where(
            and(
              eq(socialConnections.workspaceId, workspace.id),
              inArray(socialConnections.id, data.connectionIds),
              notInArray(socialConnections.status, ["disconnected"]),
            ),
          )
      : [];

  if (data.connectionIds.length > 0 && connections.length === 0) {
    return { ok: false, error: "Those accounts are not connected to this workspace." };
  }
  if (data.mode !== "draft" && connections.length === 0) {
    return { ok: false, error: "Choose at least one connected account before publishing." };
  }

  const media = data.mediaIds.length
    ? await db
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.workspaceId, workspace.id), inArray(mediaAssets.id, data.mediaIds)))
    : [];

  if (media.length !== data.mediaIds.length) {
    return { ok: false, error: "Some selected media no longer exists." };
  }

  const errors: string[] = [];
  const captionsByPlatform = new Map<Platform, string>();
  // Drafts may be incomplete: publish constraints become advisories until the
  // user actually schedules or publishes.
  const strict = data.mode !== "draft";

  for (const connection of connections) {
    if (!isPlatform(connection.platform)) {
      errors.push(`${connection.platform} is not a supported platform.`);
      continue;
    }
    const platform = connection.platform;
    const spec = getPlatform(platform)!;
    const caption = (data.captions[platform] ?? data.content).trim();

    const validation = validateCaption(platform, caption);
    if (strict) {
      errors.push(...validation.errors.map((error) => `${spec.label}: ${error}`));
      warnings.push(...validation.warnings.map((warning) => `${spec.label}: ${warning}`));
    } else {
      warnings.push(
        ...validation.errors.map((error) => `${spec.label}: ${error} (fix before publishing)`),
      );
    }

    const mediaIssues: string[] = [];
    if (media.length > spec.limits.maxImages) {
      mediaIssues.push(`${spec.label} accepts at most ${spec.limits.maxImages} media items.`);
    }
    for (const asset of media) {
      const allowedTypes = asset.kind === "video" ? spec.limits.videoTypes : spec.limits.imageTypes;
      if (!allowedTypes.includes(asset.mimeType)) {
        mediaIssues.push(`${spec.label} does not accept ${asset.mimeType} (${asset.filename}).`);
      }
    }
    if (["instagram", "tiktok", "youtube"].includes(platform) && media.length === 0) {
      mediaIssues.push(`${spec.label} needs at least one image or video before publishing.`);
    }
    if (platform === "tiktok" && media.length > 0 && media.every((asset) => asset.kind !== "video")) {
      mediaIssues.push("TikTok requires a video before publishing.");
    }

    if (strict) errors.push(...mediaIssues);
    else warnings.push(...mediaIssues);
    captionsByPlatform.set(platform, caption);
  }

  if (errors.length > 0) {
    return { ok: false, error: "This post would be rejected by the platform.", details: errors };
  }

  let scheduledAt: Date | null = null;
  if (data.mode === "schedule") {
    if (!data.scheduledAt) return { ok: false, error: "Pick a date and time to schedule." };
    scheduledAt = new Date(data.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) return { ok: false, error: "That date could not be read." };
    if (scheduledAt.getTime() < Date.now() - 60_000) {
      return { ok: false, error: "Scheduled time is in the past. Choose a future time or publish now." };
    }
  }

  if (data.postId) {
    const [existing] = await db
      .select()
      .from(posts)
      .where(and(eq(posts.id, data.postId), eq(posts.workspaceId, workspace.id)))
      .limit(1);
    if (!existing) return { ok: false, error: "That post does not belong to this workspace." };
    if (["published", "publishing"].includes(existing.status)) {
      return { ok: false, error: "Published posts cannot be edited. Compose a new post instead." };
    }
    await db.delete(postPlatforms).where(eq(postPlatforms.postId, existing.id));
    await db.delete(postMedia).where(eq(postMedia.postId, existing.id));
  }

  const status = data.mode === "draft" ? "draft" : "scheduled";
  const targetStatus = data.mode === "draft" ? "draft" : "scheduled";

  let postId = data.postId;
  if (postId) {
    await db
      .update(posts)
      .set({
        title: data.title,
        content: data.content,
        status,
        scheduledAt,
        updatedAt: new Date(),
        source: "composer",
      })
      .where(eq(posts.id, postId));
  } else {
    const [created] = await db
      .insert(posts)
      .values({
        workspaceId: workspace.id,
        authorId: user.id,
        title: data.title,
        content: data.content,
        status,
        scheduledAt,
        source: "composer",
      })
      .returning({ id: posts.id });
    postId = created.id;
  }

  // Drizzle rejects an empty insert, and a channel-less draft is legitimate.
  if (connections.length > 0) {
    await db.insert(postPlatforms).values(
      connections.map((connection) => ({
        postId: postId!,
        connectionId: connection.id,
        platform: connection.platform,
        caption: captionsByPlatform.get(connection.platform as Platform) ?? data.content,
        status: targetStatus,
      })),
    );
  }

  if (media.length > 0) {
    await db.insert(postMedia).values(
      media.map((asset, index) => ({ postId: postId!, mediaId: asset.id, position: index })),
    );
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: data.mode === "draft" ? "draft_saved" : data.mode === "schedule" ? "post_scheduled" : "post_queued",
    message:
      data.mode === "draft"
        ? `Saved draft “${data.title || data.content.slice(0, 40)}”.`
        : data.mode === "schedule"
          ? `Scheduled for ${scheduledAt?.toISOString()} across ${connections.length} platform(s).`
          : `Queued immediate publish across ${connections.length} platform(s).`,
    metadata: { postId },
  });

  if (data.mode === "schedule" && scheduledAt) {
    if (isInngestConfigured) {
      try {
        // Inngest runs this at the exact time; the one-minute dispatcher is a
        // second safety net, and both paths share the same atomic row claim.
        await inngest.send({
          name: "socialiq/post.publish",
          data: { postId, reason: "scheduled" },
          ts: scheduledAt.getTime(),
        });
      } catch (error) {
        warnings.push(
          `Saved and scheduled. The Inngest event could not be queued (${error instanceof Error ? error.message : "unknown error"}); the dispatcher will pick it up within a minute.`,
        );
      }
    } else if (isJobsConfigured) {
      const msAhead = scheduledAt.getTime() - Date.now();
      if (msAhead <= 7 * 24 * 60 * 60 * 1000) {
        const dispatch = await dispatchJob({
          kind: "publish_post",
          path: "/api/jobs/publish",
          body: { postId },
          runAt: scheduledAt,
          workspaceId: workspace.id,
          idempotencyKey: `publish:${postId}`,
        });
        if (!dispatch.dispatched) {
          warnings.push(
            `The post is saved and scheduled, but the background job was not accepted: ${dispatch.reason}`,
          );
        }
      } else {
        warnings.push(
          "This schedule is more than 7 days out and no Inngest keys are set. Add INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY so it fires automatically.",
        );
      }
    } else {
      warnings.push(
        "No scheduler is configured. Add INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY so scheduled posts fire without the browser open.",
      );
    }
  }

  if (data.mode === "now") {
    if (isInngestConfigured) {
      try {
        await inngest.send({
          name: "socialiq/post.publish",
          data: { postId, reason: "now" },
        });
        warnings.push(
          "Publishing is running in the background. Refresh the calendar to see each provider result.",
        );
      } catch (error) {
        warnings.push(
          `Background dispatch failed (${error instanceof Error ? error.message : "unknown error"}); publishing inline now.`,
        );
        const result = await publishQueuedPost(postId!, { force: true });
        warnings.push(
          ...(result.outcomes ?? [])
            .filter((outcome) => !outcome.ok)
            .map((outcome) => `${outcome.platform}: ${outcome.error ?? "failed"}`),
        );
      }
    } else if (isJobsConfigured) {
      const dispatch = await dispatchJob({
        kind: "publish_post",
        path: "/api/jobs/publish",
        body: { postId },
        workspaceId: workspace.id,
        idempotencyKey: `publish:${postId}`,
      });
      if (!dispatch.dispatched) {
        warnings.push(`Job dispatch failed: ${dispatch.reason}`);
      } else {
        warnings.push("Publishing was handed to the background queue. Refresh the calendar for the result.");
      }
    } else {
      const result = await publishQueuedPost(postId!, { force: true });
      warnings.push(
        ...(result.outcomes ?? [])
          .filter((outcome) => !outcome.ok)
          .map((outcome) => `${outcome.platform}: ${outcome.error ?? "failed"}`),
      );
      revalidatePath("/dashboard");
      revalidatePath("/dashboard/calendar");
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard/media");

  return {
    ok: true,
    postId: postId!,
    mode: data.mode,
    message:
      data.mode === "draft"
        ? "Draft saved."
        : data.mode === "schedule"
          ? "Scheduled."
          : "Publish attempt finished — check the result for each platform.",
    warnings,
  };
}

export async function cancelPost(formData: FormData) {
  const postId = String(formData.get("postId") ?? "");
  const { user, workspace } = await requireWorkspace();

  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, postId), eq(posts.workspaceId, workspace.id)))
    .limit(1);
  if (!post) return;

  await db
    .update(postPlatforms)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(postPlatforms.postId, post.id), inArray(postPlatforms.status, ["scheduled", "draft"])));
  await db.update(posts).set({ status: "cancelled", updatedAt: new Date() }).where(eq(posts.id, post.id));

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "post_cancelled",
    message: `Cancelled “${post.title || post.content.slice(0, 40) || "untitled post"}”.`,
    metadata: { postId: post.id },
  });

  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard");
}

export async function deletePost(formData: FormData) {
  const postId = String(formData.get("postId") ?? "");
  const { workspace } = await requireWorkspace();

  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, postId), eq(posts.workspaceId, workspace.id)))
    .limit(1);
  if (!post) return;
  if (post.status === "publishing" || post.status === "published") return;

  await db.delete(posts).where(eq(posts.id, post.id));
  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard");
}

export async function retryPost(formData: FormData) {
  const postId = String(formData.get("postId") ?? "");
  const { workspace } = await requireWorkspace();
  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, postId), eq(posts.workspaceId, workspace.id)))
    .limit(1);
  if (!post) return;

  if (isInngestConfigured) {
    try {
      // The replay function resets failed targets and retries them durably.
      await inngest.send({
        name: "socialiq/post.replay",
        data: { postId: post.id, reason: "replay" },
      });
      revalidatePath("/dashboard/calendar");
      revalidatePath("/dashboard");
      return;
    } catch {
      // Fall through to the inline retry so the button never silently does nothing.
    }
  }

  await db
    .update(postPlatforms)
    .set({ status: "scheduled", error: null, updatedAt: new Date() })
    .where(and(eq(postPlatforms.postId, post.id), eq(postPlatforms.status, "failed")));
  await db.update(posts).set({ status: "scheduled", updatedAt: new Date() }).where(eq(posts.id, post.id));

  await publishQueuedPost(post.id, { force: true });
  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard");
}
