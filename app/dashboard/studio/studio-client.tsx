"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PlatformIcon } from "@/components/platform-badge";
import { PLATFORM_LIST, getPlatform } from "@/lib/platforms";
import { generateStudioContent, saveStudioDraft } from "./actions";

const TASKS = [
  { id: "caption", label: "Captions", hint: "Ready-to-publish options" },
  { id: "ideas", label: "Ideas", hint: "Angles worth making" },
  { id: "rewrite", label: "Rewrite", hint: "Same facts, better rhythm" },
  { id: "hashtags", label: "Hashtags", hint: "Niche, not noise" },
  { id: "tone", label: "Change tone", hint: "Register without losing meaning" },
  { id: "adapt", label: "Adapt", hint: "Native to the platform" },
] as const;

type Task = (typeof TASKS)[number]["id"];

interface Variant {
  id: string;
  text: string;
}

export function StudioClient({
  aiConfigured,
  defaultPlatform,
  defaultTone,
  defaultLanguage,
  model,
  brandName,
}: {
  aiConfigured: boolean;
  defaultPlatform: string;
  defaultTone: string;
  defaultLanguage: string;
  model: string;
  brandName: string;
}) {
  const router = useRouter();
  const [task, setTask] = useState<Task>("caption");
  const [brief, setBrief] = useState("");
  const [platform, setPlatform] = useState(defaultPlatform);
  const [tone, setTone] = useState(defaultTone);
  const [language, setLanguage] = useState(defaultLanguage);
  const [count, setCount] = useState(3);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [engine, setEngine] = useState<"ai" | "template" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const spec = getPlatform(platform);

  const generate = async () => {
    if (brief.trim().length < 4) {
      toast.error("Describe what the post should say first.");
      return;
    }
    setLoading(true);
    setVariants([]);
    setNote(null);
    try {
      const result = await generateStudioContent({
        task,
        brief,
        platform,
        tone,
        language,
        count,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setEngine(result.engine);
      setNote(result.note ?? null);
      setVariants(result.variants.map((text, index) => ({ id: `${Date.now()}-${index}`, text })));
      if (result.engine === "template") {
        toast.message("Template mode — editable structure, not AI copy.");
      } else {
        toast.success(`Generated with ${result.model ?? "the configured model"}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const copy = async (variant: Variant) => {
    await navigator.clipboard.writeText(variant.text);
    setCopied(variant.id);
    setTimeout(() => setCopied(null), 1600);
  };

  const save = async (variant: Variant, openInPublisher: boolean) => {
    setSavingId(variant.id);
    try {
      const result = await saveStudioDraft(variant.text, `${task} · ${platform}`);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Draft saved");
      if (openInPublisher) router.push(`/dashboard/publisher?post=${result.postId}`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <section className="surface p-4">
        <div className="flex flex-wrap gap-1 border-b border-border pb-2">
          {TASKS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setTask(entry.id)}
              aria-pressed={task === entry.id}
              className={cn(
                "rounded-md px-2 py-1 text-[11.5px] transition-colors",
                task === entry.id
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              title={entry.hint}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="mt-3">
          <Label htmlFor="brief" className="label-caps">
            Brief
          </Label>
          <Textarea
            id="brief"
            value={brief}
            onChange={(event) => setBrief(event.target.value)}
            rows={5}
            placeholder="What is the post about? Include the specifics you want kept — offers, dates, the actual insight."
            className="mt-1.5 resize-y text-[13px] leading-relaxed"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            The AI may only state facts saved in{" "}
            <span className="text-foreground">AI &amp; brand voice</span>. It will not invent prices or
            policies.
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="platform" className="label-caps">
              Platform
            </Label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2">
                <PlatformIcon platform={platform} size={18} />
              </span>
              <select
                id="platform"
                value={platform}
                onChange={(event) => setPlatform(event.target.value)}
                className="h-8 w-full appearance-none rounded-lg border border-input bg-transparent pl-8 pr-2 text-[12.5px] outline-none focus-visible:border-ring"
              >
                {PLATFORM_LIST.map((entry) => (
                  <option key={entry.key} value={entry.key}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>
            {spec && (
              <p className="mt-1 text-[10.5px] text-muted-foreground">
                {spec.limits.caption.toLocaleString()} chars · {spec.limits.hashtags} hashtags
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="tone" className="label-caps">
              Tone
            </Label>
            <Input
              id="tone"
              value={tone}
              onChange={(event) => setTone(event.target.value)}
              className="mt-1.5 h-8 text-[12.5px]"
              placeholder="Confident, warm, dry…"
            />
          </div>

          <div>
            <Label htmlFor="language" className="label-caps">
              Language
            </Label>
            <Input
              id="language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="mt-1.5 h-8 text-[12.5px]"
              placeholder="English"
            />
          </div>

          <div>
            <Label htmlFor="count" className="label-caps">
              Options
            </Label>
            <div className="mt-1.5 flex gap-1">
              {[1, 2, 3, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setCount(value)}
                  aria-pressed={count === value}
                  className={cn(
                    "h-8 flex-1 rounded-md border text-[12px] transition-colors numeral",
                    count === value
                      ? "border-foreground/20 bg-muted font-medium"
                      : "border-border text-muted-foreground hover:bg-muted/60",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Button type="button" className="mt-4 h-9 w-full" onClick={generate} disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {loading ? "Working…" : aiConfigured ? "Generate" : "Generate template drafts"}
        </Button>

        <div
          className={cn(
            "mt-3 rounded-lg px-3 py-2 text-[11px] leading-relaxed",
            aiConfigured
              ? "bg-muted text-muted-foreground"
              : "bg-[var(--warn-soft)] text-[var(--warn-ink)]",
          )}
        >
          {aiConfigured ? (
            <>
              Using CloudHike AI · model <span className="font-mono text-[10.5px]">{model || "auto-selected"}</span>.
              Requests are capped by your monthly token budget.
            </>
          ) : (
            <>
              AI is not configured, so the studio produces labelled template drafts. Add{" "}
              <code className="rounded bg-black/5 px-1">AI_BASE_URL</code> and{" "}
              <code className="rounded bg-black/5 px-1">AI_API_KEY</code> to generate real copy.
            </>
          )}
        </div>

        {brandName && (
          <p className="mt-2 text-[10.5px] text-muted-foreground">
            Workspace brand: {brandName}. Edit it in AI &amp; brand voice.
          </p>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <p className="label-caps">Output</p>
          {variants.length > 0 && (
            <button
              type="button"
              onClick={generate}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              disabled={loading}
            >
              <RotateCcw className="size-3" aria-hidden /> Regenerate
            </button>
          )}
        </div>

        {variants.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 px-6 py-16 text-center">
            <Wand2 className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden />
            <p className="text-[13px] font-medium">Nothing generated yet</p>
            <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed text-muted-foreground">
              Write a brief, choose a task, and generate. Every option stays editable before it
              becomes a draft.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              {engine === "ai" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-ink)]">
                  <Sparkles className="size-2.5" aria-hidden /> AI generated
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">
                  Template draft
                </span>
              )}
              {note && <span className="leading-snug">{note}</span>}
            </div>

            {variants.map((variant, index) => (
              <article key={variant.id} className="surface p-3.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="label-caps">Option {index + 1}</p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copy(variant)}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label="Copy option"
                    >
                      {copied === variant.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                </div>
                <Textarea
                  value={variant.text}
                  onChange={(event) =>
                    setVariants((current) =>
                      current.map((entry) =>
                        entry.id === variant.id ? { ...entry, text: event.target.value } : entry,
                      ),
                    )
                  }
                  rows={Math.min(10, Math.max(4, variant.text.split("\n").length + 2))}
                  className="resize-y border-none bg-transparent p-0 text-[13px] leading-relaxed shadow-none focus-visible:ring-0"
                />
                <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                  <span className="text-[10.5px] text-muted-foreground numeral">
                    {variant.text.length} chars
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => save(variant, false)}
                      disabled={savingId === variant.id}
                    >
                      <Save className="size-3" aria-hidden /> Save draft
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => save(variant, true)}
                      disabled={savingId === variant.id}
                    >
                      {savingId === variant.id ? (
                        <Loader2 className="size-3 animate-spin" aria-hidden />
                      ) : (
                        <ArrowRight className="size-3" aria-hidden />
                      )}
                      Open in publisher
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
