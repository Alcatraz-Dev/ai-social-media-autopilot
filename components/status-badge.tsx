import { cn } from "cn";
import { statusTone } from "@/lib/format";

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]",
        statusTone(status),
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {label ?? status.replace(/_/g, " ")}
    </span>
  );
}

export function CapabilityPill({
  state,
  label,
}: {
  state: "supported" | "requires-approval" | "unsupported";
  label: string;
}) {
  const tone =
    state === "supported"
      ? "border-[var(--success-ink)]/15 bg-[var(--success-soft)] text-[var(--success-ink)]"
      : state === "requires-approval"
        ? "border-[var(--warn-ink)]/20 bg-[var(--warn-soft)] text-[var(--warn-ink)]"
        : "border-border bg-muted text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium leading-[1.2]",
        tone,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current opacity-80" aria-hidden />
      <span className="min-w-0">{label}</span>
    </span>
  );
}
