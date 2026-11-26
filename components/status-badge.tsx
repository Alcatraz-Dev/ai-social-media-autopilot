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
      ? "bg-[var(--success-soft)] text-[var(--success-ink)]"
      : state === "requires-approval"
        ? "bg-[var(--warn-soft)] text-[var(--warn-ink)]"
        : "bg-muted text-muted-foreground";
  return (
    <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[10.5px] font-medium", tone)}>
      {label}
    </span>
  );
}
