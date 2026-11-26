import "server-only";

import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  automationExecutions,
  automationRules,
  brandProfiles,
  commentReplies,
  comments,
  socialConnections,
  workspaces,
  type AutomationRule,
  type Comment,
} from "@/db/schema";
import { complete, IntegrationNotConfiguredError, isAiConfigured } from "@/lib/ai";
import { executeTool, ComposioError } from "@/lib/composio";
import { canLikeComments, getPlatform, type Platform } from "@/lib/platforms";

export type Sentiment = "positive" | "negative" | "neutral" | "question" | "spam";

export interface Classification {
  sentiment: Sentiment;
  category: string;
  confidence: number;
  engine: "ai" | "heuristic";
}

const POSITIVE = [
  "love",
  "great",
  "amazing",
  "awesome",
  "perfect",
  "thanks",
  "thank you",
  "beautiful",
  "excellent",
  "best",
  "obsessed",
  "incredible",
  "helpful",
];
const NEGATIVE = [
  "hate",
  "terrible",
  "awful",
  "worst",
  "broken",
  "refund",
  "scam",
  "disappointed",
  "angry",
  "useless",
  "never again",
  "complaint",
  "late",
  "damaged",
];
const SPAM = [
  "follow me",
  "dm me",
  "free followers",
  "click here",
  "buy followers",
  "casino",
  "crypto giveaway",
  "whatsapp +",
  "telegram",
  "promo code",
];
const SENSITIVE = ["lawyer", "sue", "legal", "lawsuit", "police", "injury", "refund", "allergic", "safety", "recall"];

const CATEGORY_RULES: Array<{ category: string; terms: string[] }> = [
  { category: "pricing", terms: ["price", "cost", "how much", "pricing", "discount", "rate", "quote", "$", "€", "£"] },
  { category: "purchase_intent", terms: ["interested", "buy", "order", "purchase", "i want", "sign me up", "available"] },
  { category: "product_inquiry", terms: ["size", "colour", "color", "ingredients", "material", "spec", "ship", "delivery", "stock"] },
  { category: "support", terms: ["help", "issue", "problem", "not working", "support", "broken", "error"] },
];

/** Deterministic classifier used when AI is not configured. Never claims to be AI. */
export function heuristicClassify(body: string): Classification {
  const text = body.toLowerCase();
  const has = (list: string[]) => list.some((term) => text.includes(term));

  if (has(SPAM)) return { sentiment: "spam", category: "spam", confidence: 80, engine: "heuristic" };
  if (text.includes("?") || /^(how|what|when|where|why|can|do|is|are|will)\b/.test(text)) {
    const matched = CATEGORY_RULES.find((rule) => rule.terms.some((term) => text.includes(term)));
    return {
      sentiment: "question",
      category: matched?.category ?? "question",
      confidence: 65,
      engine: "heuristic",
    };
  }

  const category =
    CATEGORY_RULES.find((rule) => rule.terms.some((term) => text.includes(term)))?.category ?? "general";

  if (has(NEGATIVE)) return { sentiment: "negative", category, confidence: 70, engine: "heuristic" };
  if (has(POSITIVE)) return { sentiment: "positive", category, confidence: 70, engine: "heuristic" };
  return { sentiment: "neutral", category, confidence: 50, engine: "heuristic" };
}

export async function classifyComment(params: {
  body: string;
  platform: Platform;
  workspaceId: string;
  model?: string | null;
  maxTokens?: number;
  temperature?: number;
}): Promise<Classification> {
  if (!isAiConfigured) return heuristicClassify(params.body);

  try {
    const result = await complete({
      system:
        'You classify social media comments. Reply with JSON only: {"sentiment":"positive|negative|neutral|question|spam","category":"pricing|purchase_intent|product_inquiry|support|spam|general|question","confidence":0-100}. Never guess: if unsure use neutral with a low confidence.',
      prompt: `Platform: ${params.platform}\nComment: """${params.body.slice(0, 1200)}"""`,
      json: true,
      maxTokens: 120,
      temperature: 0.1,
      workspaceId: params.workspaceId,
      model: params.model,
      task: "classify",
    });

    const parsed = JSON.parse(result.text) as Partial<Classification>;
    const sentiment = (["positive", "negative", "neutral", "question", "spam"] as const).includes(
      parsed.sentiment as Sentiment,
    )
      ? (parsed.sentiment as Sentiment)
      : "neutral";
    return {
      sentiment,
      category: typeof parsed.category === "string" && parsed.category ? parsed.category : "general",
      confidence: Math.max(0, Math.min(100, Number(parsed.confidence ?? 60))),
      engine: "ai",
    };
  } catch {
    // A provider outage must degrade to a labelled heuristic, never to invented AI output.
    return heuristicClassify(params.body);
  }
}

function ruleMatches(rule: AutomationRule, comment: Comment, classification: Classification): boolean {
  if (rule.platforms.length > 0 && !rule.platforms.includes(comment.platform)) return false;

  switch (rule.matchType) {
    case "keyword":
      return rule.keywords.some((keyword) => {
        const needle = keyword.trim().toLowerCase();
        return needle.length > 0 && comment.body.toLowerCase().includes(needle);
      });
    case "sentiment":
      return rule.categories.includes(classification.sentiment);
    case "category":
      return rule.categories.includes(classification.category);
    case "any":
      return rule.keywords.length === 0 || rule.keywords.some((k) => comment.body.toLowerCase().includes(k.toLowerCase()));
    default:
      return false;
  }
}

/** Sensitive topics always require a human. */
export function needsHumanReview(comment: Comment, classification: Classification): boolean {
  const text = comment.body.toLowerCase();
  if (SENSITIVE.some((term) => text.includes(term))) return true;
  if (classification.sentiment === "spam") return true;
  if (classification.category === "support") return true;
  return false;
}

function renderTemplate(template: string, comment: Comment): string {
  return template
    .replaceAll("{{name}}", comment.authorName.split(" ")[0] || "there")
    .replaceAll("{{handle}}", comment.authorHandle || comment.authorName)
    .trim();
}

async function recentRuleActions(ruleId: string) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(automationExecutions)
    .where(
      and(
        eq(automationExecutions.ruleId, ruleId),
        gte(automationExecutions.createdAt, since),
        eq(automationExecutions.status, "success"),
      ),
    );
  return Number(row?.count ?? 0);
}

async function withinCooldown(ruleId: string, cooldownMinutes: number) {
  if (cooldownMinutes <= 0) return false;
  const since = new Date(Date.now() - cooldownMinutes * 60 * 1000);
  const [row] = await db
    .select({ id: automationExecutions.id })
    .from(automationExecutions)
    .where(
      and(
        eq(automationExecutions.ruleId, ruleId),
        gte(automationExecutions.createdAt, since),
        eq(automationExecutions.status, "success"),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Records an execution once. Returns false when this action already ran. */
async function claimExecution(params: {
  workspaceId: string;
  ruleId: string;
  commentId: string;
  action: string;
  status: "pending";
  engine: string;
}): Promise<string | null> {
  const inserted = await db
    .insert(automationExecutions)
    .values(params)
    .onConflictDoNothing()
    .returning({ id: automationExecutions.id });
  return inserted[0]?.id ?? null;
}

export interface AutomationResult {
  rulesMatched: number;
  actionsRun: number;
  failures: string[];
  notes: string[];
}

/** Runs every enabled rule against a comment. Idempotent per rule/comment/action. */
export async function runAutomation(commentId: string): Promise<AutomationResult> {
  const result: AutomationResult = { rulesMatched: 0, actionsRun: 0, failures: [], notes: [] };

  const [comment] = await db.select().from(comments).where(eq(comments.id, commentId)).limit(1);
  if (!comment) return result;

  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, comment.workspaceId))
    .limit(1);

  if (workspace?.automationsPaused) {
    result.notes.push("Automations are paused for this workspace.");
    return result;
  }

  const [connection] = await db
    .select()
    .from(socialConnections)
    .where(eq(socialConnections.id, comment.connectionId))
    .limit(1);
  const spec = getPlatform(comment.platform);

  const classification: Classification =
    comment.sentiment === "unknown"
      ? heuristicClassify(comment.body)
      : {
          sentiment: comment.sentiment as Sentiment,
          category: comment.category,
          confidence: comment.confidence ?? 50,
          engine: comment.classificationEngine === "ai" ? "ai" : "heuristic",
        };

  const rules = await db
    .select()
    .from(automationRules)
    .where(and(eq(automationRules.workspaceId, comment.workspaceId), eq(automationRules.enabled, true)))
    .orderBy(automationRules.priority);

  const [brand] = await db
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.workspaceId, comment.workspaceId))
    .limit(1);

  const humanReview = needsHumanReview(comment, classification);

  for (const rule of rules) {
    if (!ruleMatches(rule, comment, classification)) continue;
    result.rulesMatched += 1;

    const overLimit = (await recentRuleActions(rule.id)) >= rule.dailyLimit;
    const cooling = await withinCooldown(rule.id, rule.cooldownMinutes);
    if (overLimit || cooling) {
      result.notes.push(
        `Rule “${rule.name}” skipped: ${overLimit ? "daily action limit reached" : "cooldown active"}.`,
      );
      continue;
    }

    /* ------------------------------ like ------------------------------ */
    if (rule.actions.like) {
      const executionId = await claimExecution({
        workspaceId: comment.workspaceId,
        ruleId: rule.id,
        commentId: comment.id,
        action: "like",
        status: "pending",
        engine: classification.engine,
      });

      if (!executionId) {
        result.notes.push(`Like for rule “${rule.name}” already processed.`);
      } else if (!spec || !canLikeComments(spec.key)) {
        await db
          .update(automationExecutions)
          .set({
            status: "skipped",
            detail: `${spec?.label ?? comment.platform} does not expose a comment-like API.`,
          })
          .where(eq(automationExecutions.id, executionId));
        await db.update(comments).set({ likeStatus: "unsupported" }).where(eq(comments.id, comment.id));
      } else if (!connection || connection.status !== "active" || !connection.composioAccountId) {
        await db
          .update(automationExecutions)
          .set({ status: "failed", detail: "No active provider connection." })
          .where(eq(automationExecutions.id, executionId));
        result.failures.push("Like failed: no active connection.");
      } else if (classification.sentiment !== "positive") {
        await db
          .update(automationExecutions)
          .set({ status: "skipped", detail: "Comment is not classified as positive." })
          .where(eq(automationExecutions.id, executionId));
      } else {
        try {
          const outcome = await executeTool(spec.actions.like!, {
            userId: connection.composioUserId ?? workspace?.ownerId ?? comment.workspaceId,
            connectedAccountId: connection.composioAccountId,
            args: { comment_id: comment.externalId, post_id: comment.postExternalId },
          });
          if (outcome.successful) {
            await db.update(comments).set({ likeStatus: "liked" }).where(eq(comments.id, comment.id));
            await db
              .update(automationExecutions)
              .set({ status: "success", detail: "Like confirmed by provider." })
              .where(eq(automationExecutions.id, executionId));
            result.actionsRun += 1;
          } else {
            const detail = outcome.error ?? "Provider did not confirm the like.";
            await db.update(comments).set({ likeStatus: "failed" }).where(eq(comments.id, comment.id));
            await db
              .update(automationExecutions)
              .set({ status: "failed", detail })
              .where(eq(automationExecutions.id, executionId));
            result.failures.push(detail);
          }
        } catch (error) {
          const detail =
            error instanceof ComposioError ? error.message : "Like request failed.";
          await db.update(comments).set({ likeStatus: "failed" }).where(eq(comments.id, comment.id));
          await db
            .update(automationExecutions)
            .set({ status: "failed", detail })
            .where(eq(automationExecutions.id, executionId));
          result.failures.push(detail);
        }
      }
    }

    /* ------------------------------ reply ----------------------------- */
    if (rule.actions.reply) {
      const requireApproval =
        rule.requireApproval ||
        rule.replyMode === "approve" ||
        rule.replyMode === "suggest" ||
        humanReview ||
        rule.replyMode === "manual";

      if (rule.replyMode === "manual") {
        result.notes.push(`Rule “${rule.name}” is set to manual replies.`);
        continue;
      }

      const executionId = await claimExecution({
        workspaceId: comment.workspaceId,
        ruleId: rule.id,
        commentId: comment.id,
        action: "reply",
        status: "pending",
        engine: classification.engine,
      });
      if (!executionId) continue;

      let draft = "";
      if (isAiConfigured) {
        try {
          const [reply] = await (async () => {
            const generated = await complete({
              system:
                "You write short, specific replies to social comments in the brand's voice. Never invent prices, stock, delivery times, policies or promises. If the needed fact is not in the business facts, invite the person to contact the business directly. No emoji spam, no hashtags.",
              prompt: [
                `Business facts (the only facts you may state): ${brand?.knowledge || "none provided"}`,
                `Brand voice: ${brand?.voice || "warm and precise"}`,
                `Comment: """${comment.body}"""`,
                rule.replyInstructions ? `Extra instruction: ${rule.replyInstructions}` : "",
                "Write one reply, under 320 characters. Return the reply text only.",
              ]
                .filter(Boolean)
                .join("\n"),
              maxTokens: 220,
              temperature: 0.6,
              workspaceId: comment.workspaceId,
              task: "reply",
            });
            return [generated.text];
          })();
          draft = (reply ?? "").trim();
        } catch (error) {
          if (!(error instanceof IntegrationNotConfiguredError)) {
            result.notes.push("AI reply generation failed; falling back to the rule template.");
          }
        }
      }
      if (!draft && rule.replyTemplate) draft = renderTemplate(rule.replyTemplate, comment);

      if (!draft) {
        await db
          .update(automationExecutions)
          .set({
            status: "skipped",
            detail:
              "No reply drafted: configure AI or add a reply template. SOCIALIQ does not invent business answers.",
          })
          .where(eq(automationExecutions.id, executionId));
        result.notes.push(`Rule “${rule.name}” skipped: no AI model or reply template configured.`);
        continue;
      }

      const [replyRow] = await db
        .insert(commentReplies)
        .values({
          workspaceId: comment.workspaceId,
          commentId: comment.id,
          body: draft,
          mode: rule.replyMode === "auto" ? "auto" : "ai",
          status: requireApproval ? (rule.replyMode === "suggest" ? "pending_approval" : "pending_approval") : "draft",
        })
        .returning();

      if (requireApproval) {
        await db
          .update(automationExecutions)
          .set({ status: "pending", detail: "Reply drafted and waiting for human approval." })
          .where(eq(automationExecutions.id, executionId));
        await db
          .update(comments)
          .set({
            replyStatus: rule.replyMode === "suggest" ? "suggested" : "pending_approval",
            aiSuggestion: draft,
          })
          .where(eq(comments.id, comment.id));
        result.notes.push(`Reply for “${rule.name}” queued for approval.`);
        continue;
      }

      if (!spec?.actions.reply) {
        await db
          .update(automationExecutions)
          .set({ status: "skipped", detail: "Platform has no reply endpoint." })
          .where(eq(automationExecutions.id, executionId));
        continue;
      }
      if (!connection || connection.status !== "active" || !connection.composioAccountId) {
        await db
          .update(commentReplies)
          .set({ status: "failed", error: "No active connection." })
          .where(eq(commentReplies.id, replyRow.id));
        await db
          .update(automationExecutions)
          .set({ status: "failed", detail: "No active provider connection." })
          .where(eq(automationExecutions.id, executionId));
        result.failures.push("Reply failed: no active connection.");
        continue;
      }

      try {
        const outcome = await executeTool(spec.actions.reply, {
          userId: connection.composioUserId ?? workspace?.ownerId ?? comment.workspaceId,
          connectedAccountId: connection.composioAccountId,
          args: {
            comment_id: comment.externalId,
            post_id: comment.postExternalId,
            text: draft,
            message: draft,
          },
        });
        if (outcome.successful) {
          await db
            .update(commentReplies)
            .set({ status: "sent", sentAt: new Date(), externalReplyId: null })
            .where(eq(commentReplies.id, replyRow.id));
          await db.update(comments).set({ replyStatus: "replied" }).where(eq(comments.id, comment.id));
          await db
            .update(automationExecutions)
            .set({ status: "success", detail: "Reply confirmed by provider." })
            .where(eq(automationExecutions.id, executionId));
          await db.insert(activityLogs).values({
            workspaceId: comment.workspaceId,
            type: "automation_reply",
            message: `Auto-replied to ${comment.authorName || "a comment"} on ${spec.label}.`,
            metadata: { ruleId: rule.id, commentId: comment.id },
          });
          result.actionsRun += 1;
        } else {
          const detail = outcome.error ?? "Provider did not confirm the reply.";
          await db
            .update(commentReplies)
            .set({ status: "failed", error: detail })
            .where(eq(commentReplies.id, replyRow.id));
          await db
            .update(automationExecutions)
            .set({ status: "failed", detail })
            .where(eq(automationExecutions.id, executionId));
          result.failures.push(detail);
        }
      } catch (error) {
        const detail = error instanceof ComposioError ? error.message : "Reply request failed.";
        await db
          .update(commentReplies)
          .set({ status: "failed", error: detail })
          .where(eq(commentReplies.id, replyRow.id));
        await db
          .update(automationExecutions)
          .set({ status: "failed", detail })
          .where(eq(automationExecutions.id, executionId));
        result.failures.push(detail);
      }
    }
  }

  return result;
}

/** Test harness for the rule builder: evaluates a rule against sample text. */
export async function testRule(rule: AutomationRule, sample: string) {
  const classification = isAiConfigured ? await classifyComment({
    body: sample,
    platform: (rule.platforms[0] as Platform) ?? "facebook",
    workspaceId: rule.workspaceId,
  }) : heuristicClassify(sample);

  const matches =
    rule.matchType === "keyword"
      ? rule.keywords.some((keyword) => keyword && sample.toLowerCase().includes(keyword.toLowerCase()))
      : rule.matchType === "sentiment"
        ? rule.categories.includes(classification.sentiment)
        : rule.matchType === "category"
          ? rule.categories.includes(classification.category)
          : true;

  return {
    matches,
    classification,
    humanReview: SENSITIVE.some((term) => sample.toLowerCase().includes(term)) || classification.sentiment === "spam",
  };
}

export async function latestExecutions(workspaceId: string, limit = 20) {
  return db
    .select({
      id: automationExecutions.id,
      action: automationExecutions.action,
      status: automationExecutions.status,
      detail: automationExecutions.detail,
      createdAt: automationExecutions.createdAt,
      ruleName: automationRules.name,
      commentBody: comments.body,
      platform: comments.platform,
    })
    .from(automationExecutions)
    .innerJoin(automationRules, eq(automationExecutions.ruleId, automationRules.id))
    .innerJoin(comments, eq(automationExecutions.commentId, comments.id))
    .where(eq(automationExecutions.workspaceId, workspaceId))
    .orderBy(desc(automationExecutions.createdAt))
    .limit(limit);
}
