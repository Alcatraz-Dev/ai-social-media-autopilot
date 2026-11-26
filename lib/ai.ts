import "server-only";

import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiSettings, aiUsage, brandProfiles } from "@/db/schema";
import { isAiConfigured, serverEnv } from "@/lib/env";

export class IntegrationNotConfiguredError extends Error {
  integration: "ai" | "composio" | "jobs" | "storage" | "email";
  constructor(integration: IntegrationNotConfiguredError["integration"], message: string) {
    super(message);
    this.name = "IntegrationNotConfiguredError";
    this.integration = integration;
  }
}

export class AiRequestError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "AiRequestError";
    this.status = status;
  }
}

export interface AiModel {
  id: string;
  ownedBy?: string;
  inputPrice?: number;
  outputPrice?: number;
}

export type AiTask =
  | "caption"
  | "ideas"
  | "rewrite"
  | "hashtags"
  | "tone"
  | "translate"
  | "adapt"
  | "reply"
  | "classify";

interface ModelCache {
  at: number;
  models: AiModel[];
}

const globalForAi = globalThis as unknown as { __socialiqModels?: ModelCache };
const MODEL_CACHE_MS = 10 * 60 * 1000;

function headers() {
  return {
    "content-type": "application/json",
    authorization: `Bearer ${serverEnv.ai.apiKey}`,
  };
}

export async function listAiModels(): Promise<AiModel[]> {
  if (!isAiConfigured) {
    throw new IntegrationNotConfiguredError(
      "ai",
      "CloudHike AI is not configured. Add AI_BASE_URL and AI_API_KEY.",
    );
  }

  const cached = globalForAi.__socialiqModels;
  if (cached && Date.now() - cached.at < MODEL_CACHE_MS && cached.models.length > 0) {
    return cached.models;
  }

  const response = await fetch(`${serverEnv.ai.baseUrl}/models`, {
    headers: { authorization: `Bearer ${serverEnv.ai.apiKey}` },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as
      | { error?: { message?: string }; message?: string }
      | null;
    throw new AiRequestError(
      detail?.error?.message ??
        detail?.message ??
        `Could not list AI models (${response.status}). Check AI_BASE_URL and AI_API_KEY.`,
      response.status,
    );
  }

  const payload = (await response.json()) as {
    data?: Array<{
      id: string;
      owned_by?: string;
      pricing?: { input_per_million_usd?: number; output_per_million_usd?: number };
    }>;
  };

  const models: AiModel[] = (payload.data ?? [])
    .filter((model) => typeof model.id === "string")
    .map((model) => ({
      id: model.id,
      ownedBy: model.owned_by,
      inputPrice: model.pricing?.input_per_million_usd,
      outputPrice: model.pricing?.output_per_million_usd,
    }));

  globalForAi.__socialiqModels = { at: Date.now(), models };
  return models;
}

/** Resolves a usable model: workspace choice, env default, then the live catalog. */
export async function resolveModel(preferred?: string | null): Promise<string> {
  const wanted = preferred?.trim() || serverEnv.ai.model?.trim();
  let models: AiModel[] = [];
  try {
    models = await listAiModels();
  } catch {
    if (wanted) return wanted;
    throw new IntegrationNotConfiguredError(
      "ai",
      "No AI model is available. Configure AI_BASE_URL and AI_API_KEY, or set AI_DEFAULT_MODEL.",
    );
  }
  if (wanted) {
    const match = models.find((model) => model.id === wanted);
    if (match) return match.id;
  }
  const fallback =
    models.find((model) => /gemini-2\.5-flash|gpt-5-mini|claude-haiku|deepseek-chat/i.test(model.id)) ??
    models[0];
  if (!fallback) {
    throw new AiRequestError("The AI provider returned an empty model list.");
  }
  return fallback.id;
}

interface CompleteOptions {
  system: string;
  prompt: string;
  model?: string | null;
  maxTokens?: number;
  temperature?: number;
  json?: boolean;
  workspaceId?: string;
  task?: AiTask;
}

export interface CompletionResult {
  text: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
}

export async function complete(options: CompleteOptions): Promise<CompletionResult> {
  if (!isAiConfigured) {
    throw new IntegrationNotConfiguredError(
      "ai",
      "CloudHike AI is not configured. Add AI_BASE_URL and AI_API_KEY in .env, then restart the app.",
    );
  }
  await assertBudget(options.workspaceId);

  const model = await resolveModel(options.model);
  const maxTokens = Math.min(Math.max(options.maxTokens ?? 700, 64), 2000);
  const temperature = Math.min(Math.max(options.temperature ?? 0.7, 0), 1.2);

  const response = await fetch(`${serverEnv.ai.baseUrl}/chat/completions`, {
    method: "POST",
    headers: headers(),
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature,
      ...(options.json ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.prompt },
      ],
    }),
  });

  const payload = (await response.json().catch(() => null)) as
    | {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
        error?: { message?: string };
      }
    | null;

  if (!response.ok) {
    throw new AiRequestError(
      payload?.error?.message ?? `AI request failed with status ${response.status}.`,
      response.status,
    );
  }

  const text = payload?.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new AiRequestError("The AI provider returned an empty response.");

  const result: CompletionResult = {
    text,
    model,
    promptTokens: payload?.usage?.prompt_tokens ?? 0,
    completionTokens: payload?.usage?.completion_tokens ?? 0,
  };

  if (options.workspaceId) {
    await db.insert(aiUsage).values({
      workspaceId: options.workspaceId,
      task: options.task ?? "caption",
      model: result.model,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
    });
  }

  return result;
}

async function assertBudget(workspaceId?: string) {
  if (!workspaceId) return;
  const [settings] = await db
    .select()
    .from(aiSettings)
    .where(eq(aiSettings.workspaceId, workspaceId))
    .limit(1);
  if (!settings) return;

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [usage] = await db
    .select({
      total: sql<number>`coalesce(sum(${aiUsage.promptTokens} + ${aiUsage.completionTokens}), 0)`,
    })
    .from(aiUsage)
    .where(and(eq(aiUsage.workspaceId, workspaceId), gte(aiUsage.createdAt, since)));

  if (Number(usage?.total ?? 0) >= settings.monthlyTokenBudget) {
    throw new AiRequestError(
      `Monthly AI budget reached (${settings.monthlyTokenBudget.toLocaleString()} tokens). Raise the budget in Settings → AI.`,
    );
  }
}

export { isAiConfigured } from "@/lib/env";

export async function aiUsageThisMonth(workspaceId: string) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      task: aiUsage.task,
      model: aiUsage.model,
      promptTokens: sql<number>`coalesce(sum(${aiUsage.promptTokens}), 0)`,
      completionTokens: sql<number>`coalesce(sum(${aiUsage.completionTokens}), 0)`,
      calls: sql<number>`count(*)`,
    })
    .from(aiUsage)
    .where(and(eq(aiUsage.workspaceId, workspaceId), gte(aiUsage.createdAt, since)))
    .groupBy(aiUsage.task, aiUsage.model);

  const totals = rows.reduce(
    (acc, row) => ({
      prompt: acc.prompt + Number(row.promptTokens),
      completion: acc.completion + Number(row.completionTokens),
      calls: acc.calls + Number(row.calls),
    }),
    { prompt: 0, completion: 0, calls: 0 },
  );

  return { rows, totals };
}

/* ------------------------------------------------------------------ *
 * Content generation
 * ------------------------------------------------------------------ */

export interface BrandContext {
  businessName: string;
  description: string;
  audience: string;
  voice: string;
  languages: string[];
  preferences: string;
  knowledge: string;
}

export async function loadBrand(workspaceId: string): Promise<BrandContext> {
  const [brand] = await db
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.workspaceId, workspaceId))
    .limit(1);
  return {
    businessName: brand?.businessName ?? "",
    description: brand?.description ?? "",
    audience: brand?.audience ?? "",
    voice: brand?.voice ?? "",
    languages: brand?.languages ?? [],
    preferences: brand?.preferences ?? "",
    knowledge: brand?.knowledge ?? "",
  };
}

const TASK_INSTRUCTIONS: Record<Exclude<AiTask, "classify">, string> = {
  caption:
    "Write ready-to-publish social captions. Lead with the strongest specific line. No filler, no emoji spam, no hashtags unless asked.",
  ideas:
    "Propose distinct content ideas. Each idea is one line: the angle, then why it earns attention. No generic advice.",
  rewrite:
    "Rewrite the provided draft. Keep every factual claim intact, improve rhythm and specificity, and do not add new claims.",
  hashtags:
    "Return hashtag sets. Mix niche and mid-size tags, no generic mega tags, no banned or spammy tags.",
  tone: "Rewrite in the requested tone without losing the original meaning or adding new claims.",
  translate:
    "Translate faithfully into the requested language, keeping brand names, product names and URLs unchanged.",
  adapt:
    "Adapt the content natively for the target platform: its length, formatting, hook style and call to action.",
  reply:
    "Write a reply to a social media comment in the brand voice. Be warm, specific and short. Never invent prices, stock, shipping times or policies: if the answer is not in the business facts, ask the person to contact the business directly.",
};

export interface GenerateInput {
  task: Exclude<AiTask, "classify">;
  brief: string;
  platform: string;
  tone: string;
  language: string;
  count: number;
  workspaceId: string;
  brand: BrandContext;
  model?: string | null;
  maxTokens?: number;
  temperature?: number;
}

export async function generateVariants(
  input: GenerateInput,
): Promise<{ variants: string[]; model: string; promptTokens: number; completionTokens: number }> {
  const count = Math.min(Math.max(input.count, 1), 5);
  const system = [
    "You are SOCIALIQ's content strategist.",
    "Return only the requested content, separated into numbered options.",
    "Never fabricate statistics, prices, availability, reviews or policies.",
    `Task: ${TASK_INSTRUCTIONS[input.task]}`,
  ].join("\n");

  const prompt = [
    `Platform: ${input.platform}`,
    `Tone: ${input.tone}`,
    `Language: ${input.language}`,
    `Options: ${count}`,
    input.brand.businessName ? `Business: ${input.brand.businessName}` : "",
    input.brand.description ? `What it does: ${input.brand.description}` : "",
    input.brand.audience ? `Audience: ${input.brand.audience}` : "",
    input.brand.voice ? `Brand voice: ${input.brand.voice}` : "",
    input.brand.preferences ? `Content preferences: ${input.brand.preferences}` : "",
    input.brand.knowledge ? `Verified business facts (the only facts you may state): ${input.brand.knowledge}` : "",
    "",
    `Brief: ${input.brief}`,
    "",
    `Return exactly ${count} numbered options, nothing else.`,
  ]
    .filter(Boolean)
    .join("\n");

  const result = await complete({
    system,
    prompt,
    json: false,
    model: input.model,
    maxTokens: input.maxTokens ?? 900,
    temperature: input.temperature ?? 0.85,
    workspaceId: input.workspaceId,
    task: input.task,
  });

  const variants = result.text
    .split(/\n(?=\s*\d+[.)]\s)/)
    .map((chunk) => chunk.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter((chunk) => chunk.length > 0)
    .slice(0, count);

  return {
    variants: variants.length > 0 ? variants : [result.text],
    model: result.model,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
  };
}
