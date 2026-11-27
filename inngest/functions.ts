import { eq } from "drizzle-orm";
import { db } from "@/db";
import { aiRequests } from "@/db/schema";
import {
  dispatchAllDue,
  markPostScheduled,
  publishQueuedPost,
} from "@/lib/publishing";
import { composeAi, type ComposerContext, type ComposerInput } from "@/lib/composer-ai";
import { inngest } from "./client";

/**
 * Recurring dispatcher. Inngest runs this every minute, so scheduled posts fire
 * without a browser or a request in flight.
 */
export const publishScheduled = inngest.createFunction(
  {
    id: "publish-scheduled",
    name: "Publish scheduled posts",
    triggers: [{ cron: "* * * * *" }],
    // One sweep at a time; the atomic row claim already prevents double sends.
    concurrency: { limit: 1 },
  },
  async ({ step }) => step.run("dispatch-due", () => dispatchAllDue(200)),
);

interface PublishEvent {
  postId: string;
  reason?: "now" | "scheduled" | "retry" | "replay";
}

/**
 * Publishes a single post outside the request lifetime. Used by "Publish now"
 * and by scheduled events, so a slow provider never blocks the composer.
 * `publishQueuedPost` refuses targets whose scheduled time has not arrived, so
 * a stale event left behind by a reschedule is a safe no-op.
 */
export const publishPost = inngest.createFunction(
  {
    id: "publish-post",
    name: "Publish post",
    triggers: [{ event: "socialiq/post.publish" }],
    concurrency: { limit: 1, key: "event.data.postId" },
    retries: 2,
  },
  async ({ event, step }) => {
    const { postId } = event.data as PublishEvent;
    return step.run("publish", () => publishQueuedPost(postId));
  },
);

/**
 * Replays a post: failed targets are put back in the queue and every remaining
 * target is attempted again. Already-published targets are never re-sent.
 */
export const replayPost = inngest.createFunction(
  {
    id: "replay-post",
    name: "Replay failed post",
    triggers: [{ event: "socialiq/post.replay" }],
    concurrency: { limit: 1, key: "event.data.postId" },
    retries: 2,
  },
  async ({ event, step }) => {
    const { postId } = event.data as PublishEvent;
    await step.run("reset-failed-targets", () => markPostScheduled(postId));
    return step.run("publish", () => publishQueuedPost(postId, { force: true }));
  },
);

interface ComposeEvent {
  requestId: string;
  input: ComposerInput;
  context: ComposerContext;
}

/**
 * The composer's model call. Running it here (instead of a server action) is
 * what lets Inngest attach `gen_ai.*` metadata and show the call in AI Overview.
 */
export const composeCopy = inngest.createFunction(
  {
    id: "compose-copy",
    name: "Compose AI copy",
    triggers: [{ event: "socialiq/ai.compose" }],
  },
  async ({ event, step }) => {
    const { requestId, input, context } = event.data as ComposeEvent;

    try {
      const output = await step.run("compose", () => composeAi(input, context));
      await step.run("store-result", () =>
        db
          .update(aiRequests)
          .set({ status: "done", result: output, updatedAt: new Date() })
          .where(eq(aiRequests.id, requestId)),
      );
      return output;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The AI request failed.";
      await step.run("store-error", () =>
        db
          .update(aiRequests)
          .set({ status: "error", error: message, updatedAt: new Date() })
          .where(eq(aiRequests.id, requestId)),
      );
      throw error;
    }
  },
);

export const functions = [publishScheduled, publishPost, replayPost, composeCopy];
