import { cn } from "cn";

export function Metric({
  label,
  value,
  hint,
  tone,
  className,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "accent" | "warning";
  className?: string;
}) {
  return (
    <div className={cn("surface p-4", className)}>
      <p className="label-caps">{label}</p>
      <p
        className={cn(
          "numeral mt-2 text-[1.75rem] leading-none tracking-[-0.02em]",
          tone === "accent" && "text-[var(--accent-ink)]",
          tone === "warning" && "text-[var(--warn-ink)]",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}
