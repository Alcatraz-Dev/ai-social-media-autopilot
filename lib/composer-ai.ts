import "server-only";

import { generateTitles, generateVariants, loadBrand, resolveModel } from "@/lib/ai";

export type ComposerTask = "caption" | "enhance" | "hashtags" | "title";

export interface ComposerInput {
  task: ComposerTask;
  platform: string;
  caption?: string;
  brief?: string;
  tone?: string;
  includeTags?: boolean;
  count?: number;
}

export interface ComposerContext {
  workspaceId: string;
  model?: string | null;
  maxTokens?: number | null;
  temperature?: number | null;
}

export class ComposerInputError extends Error {}

/**
 * The single place the composer's prompt shapes live. Both the Inngest function
 * and the inline fallback call it, so behaviour cannot drift between the two.
 */
export async function composeAi(
  input: ComposerInput,
  context: ComposerContext,
): Promise<{ variants: string[]; model: string }> {
  const { task, platform, caption, brief, tone, includeTags, count } = input;
  const brand = await loadBrand(context.workspaceId);
  const draft = caption?.trim() ?? "";
  const topic = brief?.trim() ?? "";
  const toneOrDefault = tone?.trim() || brand.voice || "confident, specific, human";
  const language = brand.languages[0] || "English";

  const model = await resolveModel(context.model ?? undefined);
  const common = {
    platform,
    tone: toneOrDefault,
    language,
    workspaceId: context.workspaceId,
    brand,
    model,
    maxTokens: context.maxTokens ?? 900,
    temperature: (context.temperature ?? 70) / 100,
  };

  if (task === "title") {
    if (draft.length < 4 && topic.length < 4) {
      throw new ComposerInputError("Write or generate a caption first, then title it.");
    }
    const result = await generateTitles({
      ...common,
      brief: topic,
      content: draft,
      count: count ?? 3,
      maxTokens: 200,
    });
    return { variants: result.variants, model: result.model };
  }

  if (task === "hashtags") {
    const material = draft || topic;
    if (material.length < 4) {
      throw new ComposerInputError("Write a caption first so the tags match the post.");
    }
    const result = await generateVariants({
      ...common,
      task: "hashtags",
      brief: [
        `Post:\n${material}`,
        "Return three different hashtag sets, each on its own numbered line,",
        "mixing niche and mid-size tags. No generic mega tags.",
      ].join("\n\n"),
      count: 3,
    });
    return { variants: result.variants, model: result.model };
  }

  if (task === "enhance") {
    if (draft.length < 4) {
      throw new ComposerInputError("Write a caption first, then enhance it.");
    }
    const result = await generateVariants({
      ...common,
      task: "rewrite",
      brief: [
        `Draft:\n${draft}`,
        topic ? `Make it: ${topic}` : "",
        includeTags
          ? "Keep every factual claim intact and end with 3–5 niche hashtags."
          : "Keep every factual claim intact.",
      ]
        .filter(Boolean)
        .join("\n\n"),
      count: count ?? 3,
    });
    return { variants: result.variants, model: result.model };
  }

  if (topic.length < 4 && draft.length < 4) {
    throw new ComposerInputError(
      "Describe the post in a sentence so the AI has something to work with.",
    );
  }

  const result = await generateVariants({
    ...common,
    task: "caption",
    brief: [topic || draft, includeTags ? "End with 3–5 niche hashtags." : ""]
      .filter(Boolean)
      .join("\n\n"),
    count: count ?? 3,
  });
  return { variants: result.variants, model: result.model };
}
