"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, postPlatforms, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { dispatchJob } from "@/lib/jobs";
import { isJobsConfigured } from "@/lib/env";
import { dispatchDuePublications } from "@/lib/publishing";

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
  if (!isJobsConfigured) {
    warning =
      "Saved, but CloudHike Jobs is not configured — nothing will fire at that time until it is.";
  } else {
    const dispatch = await dispatchJob({
      kind: "publish_post",
      path: "/api/jobs/publish",
      body: { postId: post.id },
      runAt: when,
      workspaceId: workspace.id,
      idempotencyKey: `publish:${post.id}:${when.toISOString()}`,
    });
    if (!dispatch.dispatched) warning = `Saved, but the job was not accepted: ${dispatch.reason}`;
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

export async function runQueueNow() {
  const { workspace } = await requireWorkspace();
  const result = await dispatchDuePublications(workspace.id);
  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard");
  return {
    ok: true as const,
    message:
      result.claimed === 0
        ? "Nothing was due. Publications are only claimed once their scheduled time passes."
        : `${result.published} published, ${result.failed} failed out of ${result.claimed} due target(s).`,
  };
}
