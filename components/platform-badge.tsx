import Image from "next/image";
import { cn } from "cn";
import { getPlatform, type Platform } from "@/lib/platforms";

/**
 * Platform identity uses the provider's real app mark (Composio logo set),
 * never a generic glyph or a coloured circle standing in for a brand.
 */
export function PlatformIcon({
  platform,
  size = 28,
  className,
}: {
  platform: string;
  size?: number;
  className?: string;
}) {
  const spec = getPlatform(platform);
  if (!spec) return null;

  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Image
        src={spec.logo}
        alt=""
        width={size}
        height={size}
        unoptimized
        className="size-full object-contain"
      />
    </span>
  );
}

export function PlatformLabel({
  platform,
  className,
  showOrganization = false,
}: {
  platform: Platform | string;
  className?: string;
  showOrganization?: boolean;
}) {
  const spec = getPlatform(platform);
  if (!spec) return <span className={className}>{platform}</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <PlatformIcon platform={platform} size={20} />
      <span className="text-[12.5px] font-medium">{spec.label}</span>
      {showOrganization && (
        <span className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
          {spec.organization}
        </span>
      )}
    </span>
  );
}
