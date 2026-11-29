"use client";

import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import { documentIssues } from "@/lib/studio/quality";
import type { StudioDocument } from "@/lib/studio/types";

/**
 * The editor half of `npm run verify:studio`: the same wrapper and contrast
 * maths, pointed at the document on screen. Warnings only — nothing here can
 * block a save or export.
 */
export function DesignWarnings({
  document,
  onSelect,
}: {
  document: StudioDocument;
  onSelect?: (elementId: string) => void;
}) {
  const issues = useMemo(() => documentIssues(document), [document]);
  if (issues.length === 0) return null;

  const shown = issues.slice(0, 4);
  const hidden = issues.length - shown.length;

  return (
    <section className="space-y-1.5 border-t border-border p-3">
      <p className="label-caps flex items-center gap-1.5">
        <AlertTriangle className="size-3 text-[var(--warn-ink)]" aria-hidden />
        {issues.length} design {issues.length === 1 ? "warning" : "warnings"}
      </p>
      <ul className="space-y-1">
        {shown.map((issue, index) => (
          <li key={`${issue.elementId}-${index}`}>
            <button
              type="button"
              onClick={() => onSelect?.(issue.elementId)}
              disabled={!onSelect}
              className="flex w-full gap-1.5 text-left text-[10.5px] leading-snug text-muted-foreground transition-colors enabled:hover:text-foreground"
            >
              <span aria-hidden className={issue.level === "error" ? "text-[var(--danger-ink)]" : ""}>
                {issue.level === "error" ? "✕" : "·"}
              </span>
              <span>{issue.message}</span>
            </button>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <p className="pl-3.5 text-[10px] text-muted-foreground">
          and {hidden} more on other layers
        </p>
      )}
      <p className="pl-3.5 text-[10px] leading-relaxed text-muted-foreground/80">
        Text is checked for wrapping, clipping and 3:1 contrast. Export still works.
      </p>
    </section>
  );
}
