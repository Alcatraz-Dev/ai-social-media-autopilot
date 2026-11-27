import Image from "next/image";
import Link from "next/link";
import { cn } from "cn";

export function BrandMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-[#05040d] ring-1 ring-white/15",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Image
        src="/logo-mark.png"
        alt=""
        width={size}
        height={size}
        className="size-full object-cover"
      />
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
          <span className="text-[15px] font-semibold tracking-[0.12em]">SchedulAl</span>
          <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Social intelligence
          </span>
        </span>
      )}
    </Link>
  );
}
