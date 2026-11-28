"use client";

import { useState } from "react";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { requestEditPlan } from "@/app/dashboard/actions/studio";
import type { EditPlan } from "@/lib/studio/ai";

const SUGGESTIONS = [
  "Add animated subtitles for the spoken parts.",
  "Make this look like a professional product ad.",
  "Add modern motion graphics and an animated title.",
  "Create a 15-second cut for a Reel.",
  "Highlight the key product feature at the end.",
];

const POSITION_LABEL: Record<string, string> = {
  top: "Top",
  center: "Centre",
  bottom: "Bottom",
};

export function AiAssistant({
  duration,
  hasVideo,
  platform,
  aiConfigured,
  onApply,
}: {
  duration: number;
  hasVideo: boolean;
  platform: string;
  aiConfigured: boolean;
  onApply: (plan: EditPlan) => void;
}) {
  const [brief, setBrief] = useState("");
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<EditPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  const plan_ = async () => {
    setLoading(true);
    setError(null);
    setPlan(null);
    try {
      const result = await requestEditPlan({
        brief,
        duration,
        hasVideo,
        platform,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPlan(result.plan);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2 p-3">
      <div className="flex items-center gap-1.5">
        <Sparkles className="size-3.5 text-[var(--accent-ink)]" aria-hidden />
        <p className="label-caps">AI editor</p>
      </div>
      <p className="text-[10.5px] leading-relaxed text-muted-foreground">
        The model plans edits; it cannot touch footage. Every step below becomes an editable clip
        you can move, restyle or undo.
      </p>

      <textarea
        value={brief}
        onChange={(event) => setBrief(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            void plan_();
          }
        }}
        rows={4}
        placeholder="Describe the edit you want…"
        aria-label="Describe the edit you want"
        className="w-full resize-y rounded-md border border-input bg-transparent px-2 py-1.5 text-[11.5px] leading-relaxed outline-none focus-visible:border-ring"
      />

      <div className="flex flex-wrap gap-1">
        {SUGGESTIONS.slice(0, 3).map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => setBrief(suggestion)}
            className="rounded-full border border-border px-1.5 py-0.5 text-[9.5px] text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {suggestion.length > 30 ? `${suggestion.slice(0, 30)}…` : suggestion}
          </button>
        ))}
      </div>

      <Button
        type="button"
        size="sm"
        className="w-full"
        onClick={() => void plan_()}
        disabled={loading || brief.trim().length < 4}
      >
        {loading ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Wand2 className="size-3" aria-hidden />}
        {loading ? "Planning…" : "Plan this edit"}
      </Button>

      {!aiConfigured && (
        <p className="rounded bg-[var(--warn-soft)] px-2 py-1.5 text-[10px] leading-relaxed text-[var(--warn-ink)]">
          AI is not configured for this deployment. The editor and renderer work without it.
        </p>
      )}

      {error && (
        <p className="rounded bg-[var(--danger-soft)] px-2 py-1.5 text-[10.5px] leading-relaxed text-[var(--danger-ink)]">
          {error}
        </p>
      )}

      {plan && (
        <div className="rounded-md border border-border bg-card p-2">
          <p className="text-[11px] font-medium leading-snug">{plan.summary}</p>
          <ul className="mt-1.5 space-y-1">
            {plan.operations.map((operation, index) => (
              <li key={index} className="flex gap-1.5 text-[10.5px] leading-snug text-muted-foreground">
                <span className="numeral text-foreground/50">{index + 1}</span>
                <span>
                  {operation.kind === "text" && (
                    <>
                      <b className="font-medium text-foreground">{POSITION_LABEL[operation.position]}</b>{" "}
                      {operation.role}: “{operation.content}” · {operation.start.toFixed(1)}s +{" "}
                      {operation.duration.toFixed(1)}s
                    </>
                  )}
                  {operation.kind === "aspect" && <>Reframe canvas to {operation.aspect}</>}
                  {operation.kind === "trim" && <>Trim timeline to {operation.seconds}s</>}
                </span>
              </li>
            ))}
          </ul>
          {plan.notes.length > 0 && (
            <p className="mt-1.5 border-t border-border pt-1.5 text-[10px] leading-relaxed text-muted-foreground">
              {plan.notes[0]}
            </p>
          )}
          <Button
            type="button"
            size="sm"
            className="mt-2 w-full"
            onClick={() => {
              onApply(plan);
              toast.success("Plan applied — every change is editable and undoable");
              setPlan(null);
              setBrief("");
            }}
          >
            Apply {plan.operations.length} operation{plan.operations.length === 1 ? "" : "s"}
          </Button>
        </div>
      )}
    </div>
  );
}
