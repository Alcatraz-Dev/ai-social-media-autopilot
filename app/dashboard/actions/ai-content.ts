"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiRequests } from "@/db/schema";
import { inngest } from "@/inngest/client";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured, isInngestConfigured } from "@/lib/env";
import { isPlatform } from "@/lib/platforms";
import {
  composeAi,
  ComposerInputError,
  type ComposerContext,
  type ComposerInput,
} from "@/lib/composer-ai";

const inputSchema = z.object({
  task: z.enum(["caption", "enhance", "hashtags", "title"]),
  platform: z.string().min(1),
  caption: z.string().max(20000).optional(),
  brief: z.string().max(4000).optional(),
  tone: z.string().max(80).optional(),
  includeTags: z.boolean().optional(),
  count: z.number().int().min(1).max(5).optional(),
});

export type ComposerAiResult =
  | { ok: true; variants: string[]; model: string }
  | { ok: false; error: string; needsConfig?: boolean };

const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 60;

function failure(error: unknown): ComposerAiResult {
  return {
    ok: false,
    error:
      error instanceof Error ? error.message : "The AI provider could not complete this request.",
    needsConfig: error instanceof Error && error.name === "IntegrationNotConfiguredError",
  };
}

/**
 * Runs the model call inside an Inngest function and waits on the request row,
 * so the UI stays synchronous while the call is attributed to a run (needed for
 * Inngest's AI Overview). Falls back to inline generation when Inngest is not
 * configured or the dispatch fails.
 */
export async function runComposerAi(input: unknown): Promise<ComposerAiResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  }

  const { task, platform, caption, brief, tone, includeTags, count } = parsed.data;
  if (!isPlatform(platform)) {
    return { ok: false, error: "Choose a supported platform first." };
  }

  if (!isAiConfigured) {
    return {
      ok: false,
      error: "AI is not configured. Add AI_BASE_URL and AI_API_KEY in .env, then restart the app.",
      needsConfig: true,
    };
  }

  const { workspace, ai } = await requireWorkspace();
  const payload: ComposerInput = { task, platform, caption, brief, tone, includeTags, count };
  const context: ComposerContext = {
    workspaceId: workspace.id,
    model: ai?.model,
    maxTokens: ai?.maxTokens,
    temperature: ai?.temperature,
  };

  if (isInngestConfigured) {
    try {
      const [request] = await db
        .insert(aiRequests)
        .values({ workspaceId: workspace.id })
        .returning();

      await inngest.send({
        name: "socialiq/ai.compose",
        data: { requestId: request.id, input: payload, context },
      });

      for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
        const [row] = await db
          .select()
          .from(aiRequests)
          .where(eq(aiRequests.id, request.id))
          .limit(1);

        if (!row) break;
        if (row.status === "done" && row.result) {
          const result = row.result as { variants: string[]; model: string };
          return { ok: true, variants: result.variants, model: result.model };
        }
        if (row.status === "error") {
          return { ok: false, error: row.error ?? "The AI job failed." };
        }

        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      }

      return {
        ok: false,
        error: "The AI job is still running in the background. Try again in a moment.",
      };
    } catch (error) {
      console.warn(
        "[socialiq] Inngest AI dispatch failed, running inline:",
        error instanceof Error ? error.message : error,
      );
    }
  }

  try {
    const result = await composeAi(payload, context);
    return { ok: true, variants: result.variants, model: result.model };
  } catch (error) {
    if (error instanceof ComposerInputError) {
      return { ok: false, error: error.message };
    }
    return failure(error);
  }
}
