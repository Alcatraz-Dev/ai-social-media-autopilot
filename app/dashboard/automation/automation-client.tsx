"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Copy,
  FlaskConical,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/status-badge";
import { PlatformIcon } from "@/components/platform-badge";
import { EmptyState } from "@/components/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PLATFORM_LIST, PLATFORMS, canLikeComments, getPlatform } from "@/lib/platforms";
import { relativeTime } from "@/lib/format";
import {
  deleteRule,
  duplicateRule,
  saveRule,
  setAutomationsPaused,
  testRuleDraft,
  toggleRule,
  type RuleInput,
} from "@/app/dashboard/actions/automation";

export interface RuleView {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  matchType: "keyword" | "sentiment" | "category" | "any";
  keywords: string[];
  categories: string[];
  platforms: string[];
  actions: { like?: boolean; reply?: boolean };
  replyMode: "manual" | "suggest" | "approve" | "auto";
  replyTemplate: string;
  replyInstructions: string;
  requireApproval: boolean;
  dailyLimit: number;
  cooldownMinutes: number;
}

export interface ExecutionView {
  id: string;
  ruleName: string;
  action: string;
  status: string;
  detail: string | null;
  createdAt: string;
  commentBody: string;
  platform: string;
}

const SENTIMENTS = ["positive", "negative", "neutral", "question", "spam"];
const CATEGORIES = ["pricing", "purchase_intent", "product_inquiry", "support", "question", "general", "spam"];

function emptyRule(): RuleInput {
  return {
    name: "",
    description: "",
    enabled: true,
    matchType: "keyword",
    keywords: [],
    categories: [],
    platforms: [],
    actions: { like: true, reply: false },
    replyMode: "suggest",
    replyTemplate: "",
    replyInstructions: "",
    requireApproval: true,
    dailyLimit: 25,
    cooldownMinutes: 10,
  };
}

function toInput(rule: RuleView): RuleInput {
  return {
    id: rule.id,
    name: rule.name,
    description: rule.description,
    enabled: rule.enabled,
    matchType: rule.matchType,
    keywords: rule.keywords ?? [],
    categories: rule.categories ?? [],
    platforms: (rule.platforms ?? []) as RuleInput["platforms"],
    actions: rule.actions,
    replyMode: rule.replyMode,
    replyTemplate: rule.replyTemplate,
    replyInstructions: rule.replyInstructions,
    requireApproval: rule.requireApproval,
    dailyLimit: rule.dailyLimit,
    cooldownMinutes: rule.cooldownMinutes,
  };
}

export function AutomationClient({
  rules,
  executions,
  paused,
  aiConfigured,
  connectedPlatforms,
}: {
  rules: RuleView[];
  executions: ExecutionView[];
  paused: boolean;
  aiConfigured: boolean;
  connectedPlatforms: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<RuleInput | null>(null);
  const [keywordText, setKeywordText] = useState("");
  const [saving, setSaving] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testInput, setTestInput] = useState<RuleInput | null>(null);
  const [sample, setSample] = useState("");
  const [testResult, setTestResult] = useState<{
    matches: boolean;
    classification: { sentiment: string; category: string; engine: string };
    humanReview: boolean;
  } | null>(null);
  const [testing, setTesting] = useState(false);

  const openEditor = (rule?: RuleView) => {
    const input = rule ? toInput(rule) : emptyRule();
    setEditing(input);
    setKeywordText((input.keywords ?? []).join(", "));
  };

  const openTest = (rule?: RuleView) => {
    const input = rule ? toInput(rule) : emptyRule();
    setTestInput(input);
    setSample("");
    setTestResult(null);
    setTestOpen(true);
  };

  const update = (patch: Partial<RuleInput>) =>
    setEditing((current) => (current ? { ...current, ...patch } : current));

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const result = await saveRule({
        ...editing,
        categories: editing.categories ?? [],
        platforms: editing.platforms ?? [],
        keywords: keywordText
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean),
      });
      if (!result.ok) {
        toast.error(result.message);
        if (result.details?.length) result.details.forEach((detail) => toast.warning(detail));
        return;
      }
      toast.success(result.message);
      setEditing(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const run = (task: () => Promise<{ ok: boolean; message: string }>) =>
    startTransition(async () => {
      const result = await task();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      router.refresh();
    });

  const runTest = async () => {
    if (!testInput) return;
    setTesting(true);
    try {
      const result = await testRuleDraft({
        matchType: testInput.matchType,
        keywords: keywordText.split(",").map((keyword) => keyword.trim()).filter(Boolean),
        categories: testInput.categories ?? [],
        platforms: testInput.platforms ?? [],
        sample,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setTestResult({
        matches: result.matches,
        classification: result.classification,
        humanReview: result.humanReview,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div
          className={cn(
            "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px]",
            paused
              ? "border-[var(--danger-ink)]/25 bg-[var(--danger-soft)] text-[var(--danger-ink)]"
              : "border-border bg-card text-muted-foreground",
          )}
        >
          <span className={cn("size-1.5 rounded-full", paused ? "bg-[var(--danger-ink)]" : "bg-[var(--success-ink)]")} />
          {paused ? "All automations paused" : "Automations active"}
        </div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={pending}
          onClick={() => run(() => setAutomationsPaused(!paused))}
        >
          {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
          {paused ? "Resume all" : "Emergency pause"}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={() => openTest()}>
          <FlaskConical className="size-3.5" aria-hidden /> Test a rule
        </Button>
        <Button type="button" size="lg" className="ml-auto" onClick={() => openEditor()}>
          <Plus className="size-3.5" aria-hidden /> New rule
        </Button>
      </div>

      {!aiConfigured && (
        <p className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
          AI classification is not configured, so comments are classified by the deterministic
          heuristic engine and labelled as such. Rules still work; only sentiment nuance and generated
          replies need a model.
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="label-caps">Rules</p>
            <span className="text-[11px] text-muted-foreground">{rules.length} total</span>
          </div>

          {rules.length === 0 ? (
            <EmptyState
              icon={Workflow}
              title="No automation rules"
              description="A rule matches comments by keyword, sentiment or category and can like or draft a reply. Approval is required by default."
              action={
                <Button size="sm" onClick={() => openEditor()}>
                  Create the first rule
                </Button>
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {rules.map((rule) => (
                <li key={rule.id} className="surface p-3.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[13.5px] font-medium">{rule.name}</p>
                        <StatusBadge status={rule.enabled ? "active" : "draft"} label={rule.enabled ? "Active" : "Off"} />
                        {rule.requireApproval && (
                          <span className="rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--warn-ink)]">
                            Approval
                          </span>
                        )}
                      </div>
                      {rule.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
                          {rule.description}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => run(() => toggleRule(rule.id))}
                      disabled={pending}
                      aria-pressed={rule.enabled}
                      aria-label={rule.enabled ? "Disable rule" : "Enable rule"}
                      className={cn(
                        "relative mt-0.5 h-[18px] w-8 shrink-0 rounded-full transition-colors",
                        rule.enabled ? "bg-[var(--accent-ink)]" : "bg-input",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 size-[14px] rounded-full bg-white transition-transform",
                          rule.enabled ? "translate-x-[16px]" : "translate-x-0.5",
                        )}
                      />
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                      {rule.matchType === "keyword"
                        ? `keywords: ${rule.keywords.join(", ") || "none"}`
                        : rule.matchType === "any"
                          ? "every comment"
                          : `${rule.matchType}: ${rule.categories.join(", ") || "none"}`}
                    </span>
                    {rule.actions.like && (
                      <span className="rounded bg-[var(--success-soft)] px-1.5 py-0.5 text-[var(--success-ink)]">
                        like
                      </span>
                    )}
                    {rule.actions.reply && (
                      <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent-ink)]">
                        reply · {rule.replyMode}
                      </span>
                    )}
                    <span className="text-muted-foreground numerals">
                      {rule.dailyLimit}/day · {rule.cooldownMinutes}m cooldown
                    </span>
                    {rule.platforms.length > 0 && (
                      <span className="flex items-center gap-1">
                        {rule.platforms.map((platform) => (
                          <PlatformIcon key={platform} platform={platform} size={14} />
                        ))}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center gap-1 border-t border-border pt-2">
                    <button
                      type="button"
                      onClick={() => openTest(rule)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <FlaskConical className="size-2.5" aria-hidden /> Test
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(rule)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="size-2.5" aria-hidden /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => run(() => duplicateRule(rule.id))}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Copy className="size-2.5" aria-hidden /> Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => run(() => deleteRule(rule.id))}
                      className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-2.5" aria-hidden /> Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="label-caps">Recent executions</p>
            <span className="text-[11px] text-muted-foreground">audit trail</span>
          </div>
          <div className="surface overflow-hidden">
            {executions.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <ShieldAlert className="mx-auto mb-2 size-5 text-muted-foreground" aria-hidden />
                <p className="text-[12.5px] font-medium">No executions yet</p>
                <p className="mx-auto mt-1 max-w-[16rem] text-[11px] leading-relaxed text-muted-foreground">
                  Every rule run is logged with its result, including skipped actions and provider
                  errors.
                </p>
              </div>
            ) : (
              <ul className="max-h-[32rem] divide-y divide-border overflow-y-auto scroll-thin">
                {executions.map((execution) => (
                  <li key={execution.id} className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <PlatformIcon platform={execution.platform} size={16} />
                      <span className="truncate text-[11.5px] font-medium">{execution.ruleName}</span>
                      <StatusBadge status={execution.status} />
                      <span className="ml-auto text-[10px] text-muted-foreground">
                        {relativeTime(execution.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                      {execution.action} · {execution.detail ?? execution.commentBody}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-3 rounded-lg border border-border bg-card p-3">
            <p className="label-caps mb-1.5">Safety rails</p>
            <ul className="space-y-1 text-[11px] leading-relaxed text-muted-foreground">
              <li>One execution per rule, comment and action — enforced by a unique index.</li>
              <li>Per-rule daily limits and cooldowns are checked before any provider call.</li>
              <li>Sensitive, legal, support and spam comments always route to a human.</li>
              <li>Auto-like is only attempted where the network exposes a like endpoint.</li>
              <li>Emergency pause stops every rule without deleting anything.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Editor */}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl scroll-thin">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit rule" : "New automation rule"}</DialogTitle>
            <DialogDescription>
              Rules run after a comment is classified. Nothing is posted to a network without a
              provider confirmation.
            </DialogDescription>
          </DialogHeader>

          {editing && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="label-caps">Name</Label>
                  <Input
                    value={editing.name}
                    onChange={(event) => update({ name: event.target.value })}
                    placeholder="Reply to price questions"
                    className="mt-1 h-8"
                  />
                </div>
                <div>
                  <Label className="label-caps">Match type</Label>
                  <select
                    value={editing.matchType}
                    onChange={(event) =>
                      update({ matchType: event.target.value as RuleInput["matchType"] })
                    }
                    className="mt-1 h-8 w-full rounded-lg border border-input bg-transparent px-2 text-[12.5px]"
                  >
                    <option value="keyword">Comment contains keyword</option>
                    <option value="sentiment">Sentiment is</option>
                    <option value="category">Category is</option>
                    <option value="any">Any comment</option>
                  </select>
                </div>
              </div>

              <div>
                <Label className="label-caps">Description</Label>
                <Input
                  value={editing.description}
                  onChange={(event) => update({ description: event.target.value })}
                  placeholder="What this rule is for (only you see this)"
                  className="mt-1 h-8"
                />
              </div>

              {editing.matchType === "keyword" && (
                <div>
                  <Label className="label-caps">Keywords (comma separated)</Label>
                  <Input
                    value={keywordText}
                    onChange={(event) => setKeywordText(event.target.value)}
                    placeholder="price, cost, how much"
                    className="mt-1 h-8"
                  />
                  <p className="mt-1 text-[10.5px] text-muted-foreground">
                    Case-insensitive substring match on the comment body.
                  </p>
                </div>
              )}

              {(editing.matchType === "sentiment" || editing.matchType === "category") && (
                <div>
                  <Label className="label-caps">
                    {editing.matchType === "sentiment" ? "Sentiments" : "Categories"}
                  </Label>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(editing.matchType === "sentiment" ? SENTIMENTS : CATEGORIES).map((value) => {
                      const current = editing.categories ?? [];
                      const selected = current.includes(value);
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() =>
                            update({
                              categories: selected
                                ? current.filter((entry) => entry !== value)
                                : [...current, value],
                            })
                          }
                          aria-pressed={selected}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[11px] capitalize",
                            selected
                              ? "border-[var(--accent-ink)]/40 bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                              : "border-border text-muted-foreground hover:bg-muted",
                          )}
                        >
                          {value.replace(/_/g, " ")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <Label className="label-caps">Platforms (none = all)</Label>
                <div className="mt-1 flex flex-wrap gap-1">
                  {PLATFORM_LIST.map((platform) => {
                    const selected = editing.platforms?.includes(platform.key) ?? false;
                    return (
                      <button
                        key={platform.key}
                        type="button"
                        onClick={() =>
                          update({
                            platforms: selected
                              ? (editing.platforms ?? []).filter((entry) => entry !== platform.key)
                              : [...(editing.platforms ?? []), platform.key],
                          })
                        }
                        aria-pressed={selected}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px]",
                          selected
                            ? "border-foreground/20 bg-muted font-medium"
                            : "border-border text-muted-foreground hover:bg-muted",
                        )}
                      >
                        <PlatformIcon platform={platform.key} size={14} />
                        {platform.label}
                        {connectedPlatforms.includes(platform.key) && (
                          <span className="size-1 rounded-full bg-[var(--success-ink)]" aria-label="connected" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border p-2.5">
                  <label className="flex items-center gap-2 text-[12px] font-medium">
                    <input
                      type="checkbox"
                      checked={editing.actions?.like ?? false}
                      onChange={(event) =>
                        update({ actions: { ...editing.actions, like: event.target.checked } })
                      }
                      className="size-3.5 accent-[var(--accent-ink)]"
                    />
                    Like positive comments
                  </label>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                    Only attempted where the platform has a like API:{" "}
                    {PLATFORMS.filter((platform) => canLikeComments(platform))
                      .map((platform) => getPlatform(platform)?.label)
                      .join(", ") || "none"}
                    .
                  </p>
                </div>
                <div className="rounded-lg border border-border p-2.5">
                  <label className="flex items-center gap-2 text-[12px] font-medium">
                    <input
                      type="checkbox"
                      checked={editing.actions?.reply ?? false}
                      onChange={(event) =>
                        update({ actions: { ...editing.actions, reply: event.target.checked } })
                      }
                      className="size-3.5 accent-[var(--accent-ink)]"
                    />
                    Draft or send a reply
                  </label>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                    Replies are drafted from your business facts, never invented.
                  </p>
                </div>
              </div>

              {editing.actions?.reply && (
                <div className="space-y-3 rounded-lg border border-border p-3">
                  <div>
                    <Label className="label-caps">Reply mode</Label>
                    <select
                      value={editing.replyMode}
                      onChange={(event) =>
                        update({ replyMode: event.target.value as RuleInput["replyMode"] })
                      }
                      className="mt-1 h-8 w-full rounded-lg border border-input bg-transparent px-2 text-[12.5px]"
                    >
                      <option value="manual">Manual — never draft automatically</option>
                      <option value="suggest">AI suggestion in the inbox</option>
                      <option value="approve">Draft, then require approval</option>
                      <option value="auto">Send automatically (safety checks still apply)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="label-caps">Deterministic reply template (optional)</Label>
                    <Input
                      value={editing.replyTemplate}
                      onChange={(event) => update({ replyTemplate: event.target.value })}
                      placeholder="Thanks {{name}} — message us and we'll help with that."
                      className="mt-1 h-8"
                    />
                    <p className="mt-1 text-[10.5px] text-muted-foreground">
                      Used when AI is unavailable. <code>{"{{name}}"}</code> is replaced with the
                      commenter&apos;s first name.
                    </p>
                  </div>
                  <div>
                    <Label className="label-caps">Extra instruction for AI</Label>
                    <Textarea
                      value={editing.replyInstructions}
                      onChange={(event) => update({ replyInstructions: event.target.value })}
                      rows={2}
                      placeholder="Mention that sizing runs true. Never quote a price."
                      className="mt-1 resize-y text-[12px]"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={editing.requireApproval}
                      onChange={(event) => update({ requireApproval: event.target.checked })}
                      className="size-3.5 accent-[var(--accent-ink)]"
                    />
                    Require human approval before sending
                  </label>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="label-caps">Daily action limit</Label>
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    value={editing.dailyLimit}
                    onChange={(event) => update({ dailyLimit: Number(event.target.value) })}
                    className="mt-1 h-8"
                  />
                </div>
                <div>
                  <Label className="label-caps">Cooldown (minutes)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={1440}
                    value={editing.cooldownMinutes}
                    onChange={(event) => update({ cooldownMinutes: Number(event.target.value) })}
                    className="mt-1 h-8"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <label className="flex items-center gap-2 text-[12px]">
                  <input
                    type="checkbox"
                    checked={editing.enabled}
                    onChange={(event) => update({ enabled: event.target.checked })}
                    className="size-3.5 accent-[var(--accent-ink)]"
                  />
                  Rule is active
                </label>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                  <Button type="button" size="sm" onClick={save} disabled={saving}>
                    {saving && <Loader2 className="size-3 animate-spin" aria-hidden />}
                    {editing.id ? "Save changes" : "Create rule"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Tester */}
      <Dialog open={testOpen} onOpenChange={setTestOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Test the rule</DialogTitle>
            <DialogDescription>
              Runs the classifier and matching logic against a sample comment. It never touches a
              provider or sends anything.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Textarea
              value={sample}
              onChange={(event) => setSample(event.target.value)}
              rows={3}
              placeholder="How much does the studio membership cost?"
              className="resize-y text-[12.5px]"
            />
            <Button type="button" size="sm" onClick={runTest} disabled={testing || !sample.trim()}>
              {testing && <Loader2 className="size-3 animate-spin" aria-hidden />}
              Run test
            </Button>
            {testResult && (
              <div className="space-y-2 rounded-lg border border-border p-3 text-[12px]">
                <p className={testResult.matches ? "font-medium text-[var(--success-ink)]" : "font-medium text-muted-foreground"}>
                  {testResult.matches ? "Rule matches" : "Rule does not match"}
                </p>
                <p className="text-[11.5px] text-muted-foreground">
                  Sentiment: <strong>{testResult.classification.sentiment}</strong> · category:{" "}
                  <strong>{testResult.classification.category}</strong> · engine:{" "}
                  {testResult.classification.engine}
                </p>
                {testResult.humanReview && (
                  <p className="rounded bg-[var(--warn-soft)] px-2 py-1.5 text-[11px] leading-relaxed text-[var(--warn-ink)]">
                    This comment would be routed to human review regardless of the rule mode.
                  </p>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
