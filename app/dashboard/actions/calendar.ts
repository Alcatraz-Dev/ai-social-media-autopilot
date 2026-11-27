"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, postPlatforms, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { inngest } from "@/inngest/client";
import { dispatchJob } from "@/lib/jobs";
import { isInngestConfigured, isJobsConfigured } from "@/lib/env";

export type MoveResult = { ok: boolean; message: string; warning?: string };

export async function reschedulePost(postId: string, iso: string): Promise<MoveResult> {
  const { user, workspace } = await requireWorkspace();
  const when = new Date(iso);
  if (!postId || Number.isNaN(when.getTime())) {
    return { ok: false, message: "That date could not be read." };
  }

  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, postId), eq(posts.workspaceId, workspace.id)))
    .limit(1);

  if (!post) return { ok: false, message: "Post not found in this workspace." };
  if (post.status === "published" || post.status === "publishing") {
    return { ok: false, message: "Published posts cannot be rescheduled." };
  }

  await db
    .update(posts)
    .set({ scheduledAt: when, status: "scheduled", updatedAt: new Date() })
    .where(eq(posts.id, post.id));

  await db
    .update(postPlatforms)
    .set({ status: "scheduled", error: null, updatedAt: new Date() })
    .where(
      and(
        eq(postPlatforms.postId, post.id),
        inArray(postPlatforms.status, ["draft", "scheduled", "failed", "cancelled"]),
      ),
    );

  let warning: string | undefined;
  if (isInngestConfigured) {
    try {
      await inngest.send({
        name: "socialiq/post.publish",
        data: { postId: post.id, reason: "scheduled" },
        ts: when.getTime(),
      });
    } catch (error) {
      warning = `Saved. Inngest could not queue the new time (${
        error instanceof Error ? error.message : "unknown error"
      }); the dispatcher will pick it up within a minute.`;
    }
  } else if (isJobsConfigured) {
    const dispatch = await dispatchJob({
      kind: "publish_post",
      path: "/api/jobs/publish",
      body: { postId: post.id },
      runAt: when,
      workspaceId: workspace.id,
      idempotencyKey: `publish:${post.id}:${when.toISOString()}`,
    });
    if (!dispatch.dispatched) warning = `Saved, but the job was not accepted: ${dispatch.reason}`;
  } else {
    warning =
      "Saved, but no scheduler is configured — add INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY so it fires at that time.";
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "post_rescheduled",
    message: `Moved “${post.title || post.content.slice(0, 40) || "untitled"}” to ${when.toISOString()}.`,
    metadata: { postId: post.id },
  });

  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard");
  return { ok: true, message: `Moved to ${when.toLocaleString()}`, warning };
}

