"use server";

import { z } from "zod";
import { db } from "@/db";
import { activityLogs, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { generateVariants, isAiConfigured, loadBrand } from "@/lib/ai";
import { resolveModel } from "@/lib/ai";
import { templateVariants } from "@/lib/templates";
import { isPlatform } from "@/lib/platforms";

const generateSchema = z.object({
  task: z.enum(["caption", "ideas", "rewrite", "hashtags", "tone", "translate", "adapt"]),
  brief: z.string().trim().min(4, "Give the studio a little more to work with.").max(4000),
  platform: z.string().min(1),
  tone: z.string().trim().min(1).max(60),
  language: z.string().trim().min(1).max(60),
  count: z.number().int().min(1).max(5).optional(),
});

export type GenerateResult =
  | {
      ok: true;
      engine: "ai" | "template";
      model?: string;
      variants: string[];
      note?: string;
    }
  | { ok: false; error: string; needsConfig?: boolean };

export async function generateStudioContent(input: unknown): Promise<GenerateResult> {
  const parsed = generateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  }

  const { workspace, ai, brand } = await requireWorkspace();
  const { task, brief, platform, tone, language, count } = parsed.data;

  if (!isPlatform(platform)) {
    return { ok: false, error: "Choose a supported platform." };
  }

  if (!isAiConfigured) {
    return {
      ok: true,
      engine: "template",
      variants: templateVariants({ task, brief, platform, tone }),
      note: "Template mode: no AI provider is configured, so these are structural drafts, not generated copy.",
    };
  }

  try {
    const brandContext = await loadBrand(workspace.id);
    const model = await resolveModel(ai?.model);
    const result = await generateVariants({
      task,
      brief,
      platform,
      tone,
      language,
      count: count ?? 3,
      workspaceId: workspace.id,
      brand: { ...brandContext, preferences: brand?.preferences ?? brandContext.preferences },
      model,
      maxTokens: ai?.maxTokens ?? 900,
      temperature: (ai?.temperature ?? 70) / 100,
    });
    return { ok: true, engine: "ai", model: result.model, variants: result.variants };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "The AI provider could not complete this request. Nothing was saved.",
      needsConfig: error instanceof Error && error.name === "IntegrationNotConfiguredError",
    };
  }
}

export async function saveStudioDraft(content: string, title?: string) {
  const { user, workspace } = await requireWorkspace();
  const trimmed = content.trim();
  if (!trimmed) return { ok: false as const, error: "Nothing to save." };

  const [post] = await db
    .insert(posts)
    .values({
      workspaceId: workspace.id,
      authorId: user.id,
      title: title?.trim().slice(0, 120) || trimmed.split("\n")[0].slice(0, 80),
      content: trimmed.slice(0, 20000),
      status: "draft",
      source: "studio",
    })
    .returning({ id: posts.id });

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "draft_created",
    message: "Saved a studio draft.",
    metadata: { postId: post.id },
  });

  return { ok: true as const, postId: post.id };
}
