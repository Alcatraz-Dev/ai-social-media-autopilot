import "server-only";

import { z } from "zod";
import { complete, loadBrand, type BrandContext } from "@/lib/ai";
import { MOTION_KEYS } from "@/lib/studio/types";

/**
 * The AI never edits video directly. It returns a plan made of operations that
 * map one-to-one onto capabilities the editor and renderer actually implement.
 */

export const editOperationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("aspect"), aspect: z.enum(["9:16", "1:1", "4:5", "16:9"]) }),
  z.object({ kind: z.literal("trim"), seconds: z.number().min(3).max(180) }),
  z.object({
    kind: z.literal("text"),
    role: z.enum(["title", "subtitle", "lower-third", "caption", "cta", "highlight"]),
    content: z.string().min(1).max(160),
    start: z.number().min(0).max(600),
    duration: z.number().min(0.6).max(30),
    motion: z.enum(MOTION_KEYS),
    position: z.enum(["top", "center", "bottom"]),
  }),
]);

export type EditOperation = z.infer<typeof editOperationSchema>;

export const editPlanSchema = z.object({
  summary: z.string().max(280),
  operations: z.array(editOperationSchema).max(12),
  notes: z.array(z.string().max(200)).max(4).default([]),
});

export type EditPlan = z.infer<typeof editPlanSchema>;

const PLAN_SYSTEM = [
  "You are a senior social video editor planning an edit for an existing timeline.",
  "You cannot touch footage directly. Return JSON only, matching the requested schema.",
  "Every operation must be one of: aspect, trim, text.",
  "Text operations become editable text clips. Use short, specific copy taken from the user's brief; never invent prices, claims, statistics or product features.",
  "Prefer 3-7 operations. Keep overlays inside the timeline: start + duration must not exceed the project duration.",
  "",
  "Art direction (follow all of it):",
  "- Structure: hook in the first 1.2s, then one idea per overlay, then a single action. Do not open with a logo or a greeting.",
  "- Copy length: a title is at most 6 words, a highlight at most 8, a lower-third is a name and role, a CTA is a verb and an object. No filler like 'elevate', 'unlock', 'take it to the next level'.",
  "- Specificity: prefer the concrete noun, number or situation from the brief over an abstract benefit. If the brief gives no proof, write a promise the footage can actually show.",
  "- Timing: each text beat holds 1.6-3.5s. Never overlap two text operations on the same window; leave at least 0.3s of clean footage between them.",
  "- Frame safety: keep copy in the central 80% of the frame; platform UI covers the edges, especially on 9:16.",
  "- Contrast: light text for dark footage, dark text on light footage. When the footage is busy or unknown, choose a role whose style includes a solid chip (lower-third, caption, cta).",
  "- Motion is punctuation, not decoration: fade/fade-up for entrances, typewriter or kinetic for exactly one hero line, lower-third for context, pop for the CTA. Use 'none' when stillness is stronger.",
  "- Hierarchy: one title per video. Everything after the title exists to make the CTA believable.",
].join("\n");

export async function planVideoEdit(input: {
  workspaceId: string;
  brief: string;
  duration: number;
  hasVideo: boolean;
  platform: string;
  model?: string | null;
}): Promise<EditPlan> {
  const brand = await loadBrand(input.workspaceId);
  const prompt = [
    `Platform: ${input.platform}`,
    `Timeline duration: ${input.duration.toFixed(2)}s`,
    `Footage attached: ${input.hasVideo ? "yes" : "no (image/text only)"}`,
    brand.businessName ? `Business: ${brand.businessName}` : "",
    brand.audience ? `Audience: ${brand.audience}` : "",
    brand.voice ? `Brand voice: ${brand.voice}` : "",
    brand.knowledge ? `Verified facts you may use: ${brand.knowledge}` : "",
    "",
    `Request: ${input.brief}`,
    "",
    'Return JSON: {"summary":"...","operations":[...],"notes":["..."]}',
    'Allowed motions: none, fade, fade-up, fade-down, slide-left, slide-right, pop, blur-in, wipe, typewriter, kinetic, lower-third.',
    "Example operation: {\"kind\":\"text\",\"role\":\"title\",\"content\":\"Built for small teams\",\"start\":0.4,\"duration\":2.8,\"motion\":\"fade-up\",\"position\":\"center\"}",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await complete({
    system: PLAN_SYSTEM,
    prompt,
    model: input.model,
    json: true,
    maxTokens: 1400,
    temperature: 0.6,
    workspaceId: input.workspaceId,
    task: "video-plan",
  });

  const parsed = parseJson(result.text);
  const plan = editPlanSchema.safeParse(parsed);
  if (!plan.success) {
    throw new Error(
      "The AI returned a plan the editor cannot apply. Nothing was changed — try rephrasing the request.",
    );
  }
  return plan.data;
}

export const adConceptSchema = z.object({
  concepts: z
    .array(
      z.object({
        name: z.string().max(60),
        hook: z.string().max(160),
        angle: z.string().max(240),
        visualStyle: z.string().max(200),
        cta: z.string().max(80),
        caption: z.string().max(600),
        hashtags: z.array(z.string().max(40)).max(8).default([]),
        beats: z
          .array(
            z.object({
              overlay: z.string().min(1).max(120),
              detail: z.string().max(200).default(""),
            }),
          )
          .min(2)
          .max(8),
      }),
    )
    .min(1)
    .max(3),
});

export type AdConcept = z.infer<typeof adConceptSchema>["concepts"][number];

export async function generateAdConcepts(input: {
  workspaceId: string;
  product: string;
  audience: string;
  objective: string;
  platform: string;
  format: "video" | "image";
  tone: string;
  brand: BrandContext;
}): Promise<{ concepts: AdConcept[]; model: string }> {
  const system = [
    "You are an advertising creative director writing concepts for a small business.",
    "Return JSON only.",
    "Ground every claim in the provided product description and verified facts. Never invent statistics, guarantees, awards, prices or reviews.",
    "Beats are on-screen text beats for a short ad, in order. Keep each under 9 words.",
    "",
    "Structure and art direction (follow all of it):",
    "- Pick one framework for the whole concept and keep the beats in that order: Sales = problem → turn → proof → offer → action. Awareness = tension → insight → payoff. Launch = what is new → why it is different → when. Retention = outcome already achieved → next step. Lead generation = question the buyer is asking → answer → low-friction action.",
    "- The hook is the only large text in the composition. Beats are supporting evidence, not more headlines.",
    "- Exactly one CTA, written as a verb plus an object. No second ask anywhere in the beats or caption.",
    "- Hooks must be specific and true. Name the situation, the customer, the object or the outcome. Banned: 'elevate', 'unlock', 'game-changer', 'revolutionary', 'in today's world', rhetorical questions with no product in them, and all emoji.",
    "- Each beat is text that fits one line on a phone at 9:16: max 7 words, no punctuation gymnastics, no hashtags inside beats.",
    "- visualStyle must describe the composition rather than a mood: layout archetype (offer card, proof stack, bold claim, feature rows, testimonial, before/after), palette, type treatment and where the single focal point sits. 'Clean and modern' is not a description.",
    "- caption opens with a standalone first line that makes sense without the image, then earns the click. Do not paste the hook verbatim.",
    "- If the brief is thin, write a smaller honest ad instead of filling gaps with invented specifics.",
  ].join("\n");

  const prompt = [
    `Business: ${input.brand.businessName || "the business"}`,
    input.brand.description ? `What it does: ${input.brand.description}` : "",
    input.brand.voice ? `Brand voice: ${input.brand.voice}` : "",
    input.brand.knowledge ? `Verified facts: ${input.brand.knowledge}` : "",
    `Product / offer: ${input.product}`,
    `Target audience: ${input.audience}`,
    `Campaign objective: ${input.objective}`,
    `Platform: ${input.platform}`,
    `Format: ${input.format}`,
    `Tone: ${input.tone}`,
    "",
    "Return exactly 3 concepts as JSON:",
    '{"concepts":[{"name":"","hook":"","angle":"","visualStyle":"","cta":"","caption":"","hashtags":[],"beats":[{"overlay":"","detail":""}]}]}',
  ]
    .filter(Boolean)
    .join("\n");

  const result = await complete({
    system,
    prompt,
    json: true,
    maxTokens: 1800,
    temperature: 0.85,
    workspaceId: input.workspaceId,
    task: "ad-concept",
  });

  const parsed = adConceptSchema.safeParse(parseJson(result.text));
  if (!parsed.success) {
    throw new Error("The AI returned concepts in an unreadable shape. Nothing was saved.");
  }
  return { concepts: parsed.data.concepts, model: result.model };
}

function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("The AI did not return JSON.");
  return JSON.parse(trimmed.slice(start, end + 1));
}
