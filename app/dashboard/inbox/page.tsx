import type { Metadata } from "next";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { commentReplies, comments } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured, isComposioConfigured } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { InboxClient, type InboxComment } from "./inbox-client";

export const metadata: Metadata = { title: "Inbox" };
export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const { workspace } = await requireWorkspace();

  const rows = await db
    .select()
    .from(comments)
    .where(eq(comments.workspaceId, workspace.id))
    .orderBy(desc(comments.receivedAt))
    .limit(200);

  const replyRows = rows.length
    ? await db
        .select()
        .from(commentReplies)
        .where(inArray(commentReplies.commentId, rows.map((row) => row.id)))
        .orderBy(desc(commentReplies.createdAt))
    : [];

  const repliesByComment = new Map<string, InboxComment["replies"]>();
  for (const reply of replyRows) {
    const list = repliesByComment.get(reply.commentId) ?? [];
    list.push({
      id: reply.id,
      body: reply.body,
      status: reply.status,
      mode: reply.mode,
      error: reply.error,
      createdAt: reply.createdAt.toISOString(),
    });
    repliesByComment.set(reply.commentId, list);
  }

  const payload: InboxComment[] = rows.map((row) => ({
    id: row.id,
    platform: row.platform,
    authorName: row.authorName,
    authorHandle: row.authorHandle,
    body: row.body,
    sentiment: row.sentiment,
    category: row.category,
    engine: row.classificationEngine,
    confidence: row.confidence,
    likeStatus: row.likeStatus,
    replyStatus: row.replyStatus,
    aiSuggestion: row.aiSuggestion,
    receivedAt: row.receivedAt.toISOString(),
    postUrl: row.postUrl,
    permalink: row.permalink,
    replies: repliesByComment.get(row.id) ?? [],
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Engage"
        title="Unified inbox"
        description="Every comment from every connected account, classified by intent and language. Replies only go out when the provider confirms them."
      />
      <InboxClient
        comments={payload}
        composioConfigured={isComposioConfigured}
        aiConfigured={isAiConfigured}
      />
    </div>
  );
}
