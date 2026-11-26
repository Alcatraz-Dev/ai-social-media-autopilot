"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, automationRules, workspaces, type AutomationRule } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { testRule } from "@/lib/automation";
import { isAiConfigured } from "@/lib/ai";
import { PLATFORMS } from "@/lib/platforms";

const ruleSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Give the rule a name.").max(120),
  description: z.string().trim().max(400).default(""),
  enabled: z.boolean().default(true),
  matchType: z.enum(["keyword", "sentiment", "category", "any"]),
  keywords: z.array(z.string().trim().min(1)).max(30).default([]),
  categories: z.array(z.string().trim().min(1)).max(12).default([]),
  platforms: z.array(z.enum(PLATFORMS)).default([]),
  actions: z
    .object({ like: z.boolean().optional(), reply: z.boolean().optional() })
    .default({}),
  replyMode: z.enum(["manual", "suggest", "approve", "auto"]),
  replyTemplate: z.string().trim().max(1000).default(""),
  replyInstructions: z.string().trim().max(1000).default(""),
  requireApproval: z.boolean().default(true),
  dailyLimit: z.number().int().min(1).max(500).default(25),
  cooldownMinutes: z.number().int().min(0).max(1440).default(10),
});

export type RuleInput = z.input<typeof ruleSchema>;

export type RuleResult = { ok: boolean; message: string; ruleId?: string; details?: string[] };

function normalize(input: RuleInput) {
  return {
    ...input,
    keywords: (input.keywords ?? []).map((keyword) => keyword.trim()).filter(Boolean),
    categories: (input.categories ?? []).map((category) => category.trim()).filter(Boolean),
  };
}

export async function saveRule(input: RuleInput): Promise<RuleResult> {
  const parsed = ruleSchema.safeParse(normalize(input));
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the rule." };
  }
  const data = parsed.data;

  const details: string[] = [];
  if (data.matchType === "keyword" && data.keywords.length === 0) {
    details.push("Add at least one keyword, otherwise the rule can never match.");
  }
  if ((data.matchType === "sentiment" || data.matchType === "category") && data.categories.length === 0) {
    details.push("Choose at least one value to match.");
  }
  if (!data.actions.like && !data.actions.reply) {
    details.push("Choose at least one action (like, reply, or both).");
  }
  if (data.actions.reply && data.replyMode === "auto" && !data.replyTemplate && !isAiConfigured) {
    details.push(
      "Auto-reply needs either AI configured or a deterministic reply template — otherwise the rule will skip rather than invent an answer.",
    );
  }
  if (details.length > 0) return { ok: false, message: details[0], details };

  const { user, workspace } = await requireWorkspace();

  if (data.id) {
    const [existing] = await db
      .select({ id: automationRules.id })
      .from(automationRules)
      .where(and(eq(automationRules.id, data.id), eq(automationRules.workspaceId, workspace.id)))
      .limit(1);
    if (!existing) return { ok: false, message: "Rule not found in this workspace." };

    await db
      .update(automationRules)
      .set({
        name: data.name,
        description: data.description,
        enabled: data.enabled,
        matchType: data.matchType,
        keywords: data.keywords,
        categories: data.categories,
        platforms: data.platforms,
        actions: data.actions,
        replyMode: data.replyMode,
        replyTemplate: data.replyTemplate,
        replyInstructions: data.replyInstructions,
        requireApproval: data.requireApproval,
        dailyLimit: data.dailyLimit,
        cooldownMinutes: data.cooldownMinutes,
        updatedAt: new Date(),
      })
      .where(eq(automationRules.id, data.id));

    await db.insert(activityLogs).values({
      workspaceId: workspace.id,
      actorId: user.id,
      type: "rule_updated",
      message: `Updated automation rule “${data.name}”.`,
      metadata: { ruleId: data.id },
    });

    revalidatePath("/dashboard/automation");
    return { ok: true, message: "Rule updated.", ruleId: data.id };
  }

  const [created] = await db
    .insert(automationRules)
    .values({
      workspaceId: workspace.id,
      name: data.name,
      description: data.description,
      enabled: data.enabled,
      matchType: data.matchType,
      keywords: data.keywords,
      categories: data.categories,
      platforms: data.platforms,
      actions: data.actions,
      replyMode: data.replyMode,
      replyTemplate: data.replyTemplate,
      replyInstructions: data.replyInstructions,
      requireApproval: data.requireApproval,
      dailyLimit: data.dailyLimit,
      cooldownMinutes: data.cooldownMinutes,
    })
    .returning({ id: automationRules.id });

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    actorId: user.id,
    type: "rule_created",
    message: `Created automation rule “${data.name}”.`,
    metadata: { ruleId: created.id },
  });

  revalidatePath("/dashboard/automation");
  return { ok: true, message: "Rule created.", ruleId: created.id };
}

export async function toggleRule(ruleId: string): Promise<RuleResult> {
  const { workspace } = await requireWorkspace();
  const [rule] = await db
    .select()
    .from(automationRules)
    .where(and(eq(automationRules.id, ruleId), eq(automationRules.workspaceId, workspace.id)))
    .limit(1);
  if (!rule) return { ok: false, message: "Rule not found." };

  await db
    .update(automationRules)
    .set({ enabled: !rule.enabled, updatedAt: new Date() })
    .where(eq(automationRules.id, rule.id));

  revalidatePath("/dashboard/automation");
  return { ok: true, message: rule.enabled ? "Rule disabled." : "Rule enabled." };
}

export async function duplicateRule(ruleId: string): Promise<RuleResult> {
  const { workspace } = await requireWorkspace();
  const [rule] = await db
    .select()
    .from(automationRules)
    .where(and(eq(automationRules.id, ruleId), eq(automationRules.workspaceId, workspace.id)))
    .limit(1);
  if (!rule) return { ok: false, message: "Rule not found." };

  const [created] = await db
    .insert(automationRules)
    .values({
      workspaceId: workspace.id,
      name: `${rule.name} (copy)`.slice(0, 120),
      description: rule.description,
      enabled: false,
      priority: rule.priority,
      matchType: rule.matchType,
      keywords: rule.keywords,
      categories: rule.categories,
      platforms: rule.platforms,
      actions: rule.actions,
      replyMode: rule.replyMode,
      replyTemplate: rule.replyTemplate,
      replyInstructions: rule.replyInstructions,
      requireApproval: rule.requireApproval,
      dailyLimit: rule.dailyLimit,
      cooldownMinutes: rule.cooldownMinutes,
    })
    .returning({ id: automationRules.id });

  revalidatePath("/dashboard/automation");
  return { ok: true, message: "Rule duplicated (disabled).", ruleId: created.id };
}

export async function deleteRule(ruleId: string): Promise<RuleResult> {
  const { workspace } = await requireWorkspace();
  const deleted = await db
    .delete(automationRules)
    .where(and(eq(automationRules.id, ruleId), eq(automationRules.workspaceId, workspace.id)))
    .returning({ id: automationRules.id });

  revalidatePath("/dashboard/automation");
  return deleted[0]
    ? { ok: true, message: "Rule deleted. Its execution history was removed with it." }
    : { ok: false, message: "Rule not found." };
}

export async function setAutomationsPaused(paused: boolean): Promise<RuleResult> {
  const { workspace } = await requireWorkspace();
  await db
    .update(workspaces)
    .set({ automationsPaused: paused, updatedAt: new Date() })
    .where(eq(workspaces.id, workspace.id));

  await db.insert(activityLogs).values({
    workspaceId: workspace.id,
    type: paused ? "automation_paused" : "automation_resumed",
    message: paused ? "Emergency pause enabled." : "Automations resumed.",
  });

  revalidatePath("/dashboard/automation");
  revalidatePath("/dashboard");
  return { ok: true, message: paused ? "All automations paused." : "Automations resumed." };
}

export async function testRuleDraft(input: {
  matchType: "keyword" | "sentiment" | "category" | "any";
  keywords: string[];
  categories: string[];
  platforms: string[];
  sample: string;
}) {
  const { workspace } = await requireWorkspace();
  const sample = input.sample.trim();
  if (!sample) return { ok: false as const, message: "Paste a sample comment to test." };

  const synthetic = {
    id: "00000000-0000-0000-0000-000000000000",
    workspaceId: workspace.id,
    name: "test",
    description: "",
    enabled: true,
    priority: 100,
    matchType: input.matchType,
    keywords: input.keywords,
    categories: input.categories,
    platforms: input.platforms,
    actions: {},
    replyMode: "suggest",
    replyInstructions: "",
    replyTemplate: "",
    requireApproval: true,
    dailyLimit: 10,
    cooldownMinutes: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  } satisfies AutomationRule;

  const result = await testRule(synthetic, sample);
  return {
    ok: true as const,
    message: result.matches ? "The rule matches this comment." : "The rule does not match.",
    matches: result.matches,
    classification: result.classification,
    humanReview: result.humanReview,
  };
}


