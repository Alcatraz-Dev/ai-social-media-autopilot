"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  commentReplies,
  comments,
  postPlatforms,
  socialConnections,
} from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { canLikeComments, getPlatform } from "@/lib/platforms";
import { executeTool, ComposioError } from "@/lib/composio";
import { classifyComment, runAutomation } from "@/lib/automation";
import { complete, isAiConfigured, loadBrand } from "@/lib/ai";
import { isComposioConfigured } from "@/lib/env";

type ActionResult = { ok: boolean; message: string };

async function loadComment(commentId: string, workspaceId: string) {
  const [row] = await db
    .select()
    .from(comments)
    .where(and(eq(comments.id, commentId), eq(comments.workspaceId, workspaceId)))
    .limit(1);
  if (!row) return null;

  const [connection] = await db
    .select()
    .from(socialConnections)
    .where(eq(socialConnections.id, row.connectionId))
    .limit(1);

  return { comment: row, connection };
}

export async function suggestReply(commentId: string): Promise<{ ok: boolean; text?: string; message: string }> {
  const { workspace } = await requireWorkspace();
  if (!isComposioConfigured) {
    return { ok: false, message: "Composio is not configured; replies cannot be delivered anyway." };
  }
  if (!isAiConfigured) {
    return {
      ok: false,
      message: "AI is not configured. Write the reply yourself, or add AI_BASE_URL and AI_API_KEY.",
    };
  }

  const loaded = await loadComment(commentId, workspace.id);
  if (!loaded) return { ok: false, message: "Comment not found." };
  const spec = getPlatform(loaded.comment.platform);
  if (!spec || spec.capabilities.reply === "unsupported") {
    return { ok: false, message: `${spec?.label ?? "This platform"} has no reply endpoint.` };
  }

  const brand = await loadBrand(workspace.id);

  try {
    const result = await complete({
      system:
        "You draft replies to social comments for a brand. Be warm, specific and brief. Never invent prices, stock, delivery times, policies or promises. If a needed fact is missing, invite the person to contact the business directly. Return only the reply text.",
      prompt: [
        `Business: ${brand.businessName || "unspecified"}`,
        `What it does: ${brand.description || "unspecified"}`,
        `Verified facts (the only facts you may use): ${brand.knowledge || "none provided"}`,
        `Brand voice: ${brand.voice || "warm and precise"}`,
        `Platform: ${spec.label}`,
        `Comment from ${loaded.comment.authorName || "a user"}: """${loaded.comment.body}"""`,
        "Write one reply under 320 characters.",
      ].join("\n"),
      maxTokens: 240,
      temperature: 0.6,
      workspaceId: workspace.id,
      task: "reply",
    });

    await db
      .update(comments)
      .set({ aiSuggestion: result.text, replyStatus: "suggested" })
      .where(eq(comments.id, commentId));

    revalidatePath("/dashboard/inbox");
    return { ok: true, text: result.text, message: "Suggestion drafted. Review before sending." };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "The AI provider could not draft a reply.",
    };
  }
}

export async function sendReply(input: { commentId: string; body: string }): Promise<ActionResult> {
  const { user, workspace } = await requireWorkspace();
  const body = input.body.trim();
  if (body.length < 2) return { ok: false, message: "Write a reply first." };
  if (body.length > 2000) return { ok: false, message: "Replies are limited to 2000 characters." };

  const loaded = await loadComment(input.commentId, workspace.id);
  if (!loaded) return { ok: false, message: "Comment not found." };
  const { comment, connection } = loaded;
  const spec = getPlatform(comment.platform);

  if (!spec) return { ok: false, message: "Unsupported platform." };
  if (!spec.actions.reply || spec.capabilities.reply === "unsupported") {
    return { ok: false, message: `${spec.label} does not expose a comment reply API.` };
  }
  if (!connection || connection.status !== "active" || !connection.composioAccountId) {
    return { ok: false, message: `No active ${spec.label} connection. Reconnect, then retry.` };
  }
  if (!isComposioConfigured) {
    return { ok: false, message: "Composio is not configured, so nothing was sent." };
  }

  let outcome;
  try {
    outcome = await executeTool(spec.actions.reply, {
      userId: connection.composioUserId ?? workspace.ownerId,
      connectedAccountId: connection.composioAccountId,
      args: {
        comment_id: comment.externalId,
        post_id: comment.postExternalId,
        text: body,
        message: body,
      },
    });
  } catch (error) {
    const message = error instanceof ComposioError ? error.message : "The reply request failed.";
    await db.insert(commentReplies).values({
      workspaceId: workspace.id,
      commentId: comment.id,
      body,
      mode: "manual",
      status: "failed",
      error: message,
    });
    return { ok: false, message };
  }

  const sent = outcome.successful;
  await db.insert(commentReplies).values({
    workspaceId: workspace.id,
    commentId: comment.id,
    body,
    mode: "manual",
    status: sent ? "sent" : "failed",
    error: sent ? null : (outcome.error ?? "Provider did not confirm the reply."),
    sentAt: sent ? new Date() : null,
  });

  if (sent) {
    await db.update(comments).set({ replyStatus: "replied", aiSuggestion: null }).where(eq(comments.id, comment.id));
    await db.insert(activityLogs).values({
      workspaceId: workspace.id,
      actorId: user.id,
      type: "reply_sent",
      message: `Replied to ${comment.authorName || "a comment"} on ${spec.label}.`,
      metadata: { commentId: comment.id },
    });
    revalidatePath("/dashboard/inbox");
    return { ok: true, message: "Reply confirmed by the provider." };
  }

  return { ok: false, message: outcome.error ?? "The provider did not confirm the reply." };
}

export async function approveReply(replyId: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const [reply] = await db
    .select()
    .from(commentReplies)
    .where(and(eq(commentReplies.id, replyId), eq(commentReplies.workspaceId, workspace.id)))
    .limit(1);

  if (!reply) return { ok: false, message: "That draft reply no longer exists." };
  return sendReply({ commentId: reply.commentId, body: reply.body });
}

export async function likeComment(commentId: string): Promise<ActionResult> {
  const { user, workspace } = await requireWorkspace();
  const loaded = await loadComment(commentId, workspace.id);
  if (!loaded) return { ok: false, message: "Comment not found." };
  const { comment, connection } = loaded;
  const spec = getPlatform(comment.platform);
  if (!spec) return { ok: false, message: "Unsupported platform." };
  if (!canLikeComments(spec.key)) {
    return {
      ok: false,
      message: `${spec.label} does not expose a comment-like API. SOCIALIQ will not fake it.`,
    };
  }
  if (!connection?.composioAccountId || connection.status !== "active") {
    return { ok: false, message: "No active connection for this account." };
  }
  if (comment.likeStatus === "liked") {
    return { ok: true, message: "Already liked." };
  }

  try {
    const outcome = await executeTool(spec.actions.like!, {
      userId: connection.composioUserId ?? workspace.ownerId,
      connectedAccountId: connection.composioAccountId,
      args: { comment_id: comment.externalId, post_id: comment.postExternalId },
    });

    if (!outcome.successful) {
      await db.update(comments).set({ likeStatus: "failed" }).where(eq(comments.id, comment.id));
      return { ok: false, message: outcome.error ?? "The provider did not confirm the like." };
    }

    await db.update(comments).set({ likeStatus: "liked" }).where(eq(comments.id, comment.id));
    await db.insert(activityLogs).values({
      workspaceId: workspace.id,
      actorId: user.id,
      type: "comment_liked",
      message: `Liked a ${spec.label} comment.`,
      metadata: { commentId: comment.id },
    });
    revalidatePath("/dashboard/inbox");
    return { ok: true, message: "Like confirmed by the provider." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "The like request failed." };
  }
}

export async function syncComments(): Promise<{ ok: boolean; message: string; details: string[] }> {
  const { workspace } = await requireWorkspace();
  if (!isComposioConfigured) {
    return { ok: false, message: "Composio is not configured.", details: [] };
  }

  const connections = await db
    .select()
    .from(socialConnections)
    .where(and(eq(socialConnections.workspaceId, workspace.id), eq(socialConnections.status, "active")));

  if (connections.length === 0) {
    return { ok: false, message: "No active connections to sync.", details: [] };
  }

  const details: string[] = [];
  let imported = 0;
  let processed = 0;

  for (const connection of connections) {
    const spec = getPlatform(connection.platform);
    if (!spec?.actions.listComments) {
      details.push(`${spec?.label ?? connection.platform}: no comment API available.`);
      continue;
    }

    const published = await db
      .select()
      .from(postPlatforms)
      .where(
        and(
          eq(postPlatforms.connectionId, connection.id),
          eq(postPlatforms.status, "published"),
          isNotNull(postPlatforms.externalPostId),
        ),
      )
      .orderBy(desc(postPlatforms.publishedAt))
      .limit(5);

    if (published.length === 0) {
      details.push(`${spec.label}: no provider post ids yet, so there is nothing to read comments from.`);
      continue;
    }

    for (const target of published) {
      try {
        const outcome = await executeTool(spec.actions.listComments, {
          userId: connection.composioUserId ?? workspace.ownerId,
          connectedAccountId: connection.composioAccountId,
          args: { post_id: target.externalPostId, limit: 25 },
        });

        if (!outcome.successful) {
          details.push(`${spec.label}: ${outcome.error ?? "comment read failed"}`);
          continue;
        }

        const payload = outcome.data as
          | { data?: unknown[]; comments?: unknown[]; items?: unknown[] }
          | unknown[]
          | null;
        const rawList = Array.isArray(payload)
          ? payload
          : (payload?.data ?? payload?.comments ?? payload?.items ?? []);

        for (const raw of rawList.slice(0, 25)) {
          const entry = raw as {
            id?: string;
            text?: string;
            message?: string;
            comment?: string;
            timestamp?: string;
            username?: string;
            from?: { username?: string; name?: string; id?: string };
            author?: { username?: string; name?: string };
            permalink?: string;
            replies?: { data?: unknown[] };
          };
          const externalId = entry.id;
          const body = entry.text ?? entry.message ?? entry.comment;
          if (!externalId || !body) continue;

          const authorName =
            entry.from?.name ?? entry.author?.name ?? entry.username ?? entry.from?.username ?? "";
          const authorHandle = entry.from?.username ?? entry.author?.username ?? entry.username ?? "";

          const inserted = await db
            .insert(comments)
            .values({
              workspaceId: workspace.id,
              connectionId: connection.id,
              platform: connection.platform,
              externalId: String(externalId),
              postExternalId: target.externalPostId,
              postUrl: target.permalink,
              postExcerpt: null,
              authorName: String(authorName),
              authorHandle: String(authorHandle),
              body: String(body).slice(0, 4000),
              permalink: entry.permalink ?? null,
              receivedAt: entry.timestamp ? new Date(entry.timestamp) : new Date(),
            })
            .onConflictDoNothing()
            .returning({ id: comments.id });

          if (inserted[0]) {
            imported += 1;
            const classification = await classifyComment({
              body: String(body),
              platform: spec.key,
              workspaceId: workspace.id,
            });
            await db
              .update(comments)
              .set({
                sentiment: classification.sentiment,
                category: classification.category,
                confidence: classification.confidence,
                classificationEngine: classification.engine,
              })
              .where(eq(comments.id, inserted[0].id));

            await runAutomation(inserted[0].id);
            processed += 1;
          }
        }
      } catch (error) {
        details.push(
          `${spec.label}: ${error instanceof ComposioError ? error.message : "comment sync failed"}`,
        );
      }
    }
  }

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    type: "comments_synced",
    message: `Synced comments: ${imported} new, ${processed} evaluated by automation.`,
  });

  revalidatePath("/dashboard/inbox");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/automation");

  return {
    ok: true,
    message:
      imported === 0
        ? "No new comments were returned by the providers."
        : `${imported} new comment${imported === 1 ? "" : "s"} imported, ${processed} evaluated.`,
    details,
  };
}

export async function markSpam(commentId: string): Promise<ActionResult> {
  const { workspace } = await requireWorkspace();
  const loaded = await loadComment(commentId, workspace.id);
  if (!loaded) return { ok: false, message: "Comment not found." };

  await db
    .update(comments)
    .set({ sentiment: "spam", category: "spam", replyStatus: "none" })
    .where(eq(comments.id, commentId));
  revalidatePath("/dashboard/inbox");
  return { ok: true, message: "Marked as spam. Automations will not reply to it." };
}
