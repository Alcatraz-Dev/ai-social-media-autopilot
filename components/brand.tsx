import Link from "next/link";
import { cn } from "cn";

export function BrandMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center overflow-hidden rounded-[7px] bg-foreground text-background",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <span className="flex items-end gap-[2px]" style={{ height: size * 0.46 }}>
        <span className="w-[2px] rounded-full bg-current" style={{ height: "45%" }} />
        <span className="w-[2px] rounded-full bg-current" style={{ height: "100%" }} />
        <span className="w-[2px] rounded-full bg-current" style={{ height: "68%" }} />
      </span>
    </span>
  );
}

export function Wordmark({
  href = "/",
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)}>
      <BrandMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-[0.12em]">SOCIALIQ</span>
          <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Social intelligence
          </span>
        </span>
      )}
    </Link>
  );
}
