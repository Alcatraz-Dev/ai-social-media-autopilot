"use client";

import {
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
} from "lucide-react";
import { cn } from "cn";
import { getPlatform, type Platform } from "@/lib/platforms";

export interface PreviewMedia {
  url: string;
  mimeType: string;
  kind: string;
}

export interface PreviewAccount {
  name: string;
  handle: string;
  avatarUrl?: string | null;
}

interface PreviewProps {
  platform: Platform;
  caption: string;
  title?: string;
  media: PreviewMedia[];
  account: PreviewAccount;
  className?: string;
}

function MediaFrame({
  media,
  aspect,
  className,
  rounded = "rounded-sm",
}: {
  media: PreviewMedia[];
  aspect: string;
  className?: string;
  rounded?: string;
}) {
  const first = media[0];
  if (!first) {
    return (
      <div
        className={cn(
          "flex aspect-square w-full items-center justify-center bg-muted text-center",
          className,
        )}
        style={{ aspectRatio: aspect }}
      >
        <span className="px-6 text-[10.5px] leading-relaxed text-muted-foreground">
          No media attached
        </span>
      </div>
    );
  }

  return (
    <div className={cn("relative w-full overflow-hidden bg-black", rounded, className)} style={{ aspectRatio: aspect }}>
      {first.kind === "video" || first.mimeType.startsWith("video/") ? (
        <video
          src={first.url}
          className="size-full object-cover"
          muted
          playsInline
          controls={false}
          aria-label="Video preview"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={first.url} alt="" className="size-full object-cover" />
      )}
      {media.length > 1 && (
        <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[9.5px] font-medium text-white">
          1/{media.length}
        </span>
      )}
    </div>
  );
}

function Avatar({ account, size = 28 }: { account: PreviewAccount; size?: number }) {
  if (account.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={account.avatarUrl}
        alt=""
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-foreground text-background"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden
    >
      {(account.name || "S").slice(0, 1).toUpperCase()}
    </span>
  );
}

export function PlatformPreview({ platform, caption, title, media, account, className }: PreviewProps) {
  const spec = getPlatform(platform);
  if (!spec) return null;

  const text = caption.trim();
  const handle = (account.handle || account.name || "your.account").replace(/^@/, "");

  const frame = (
    <div className={cn("mx-auto w-full max-w-[340px]", className)}>
      {platform === "instagram" && (
        <div className="overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10">
          <div className="flex items-center gap-2 px-2.5 py-2">
            <Avatar account={account} size={26} />
            <div className="min-w-0">
              <p className="truncate text-[11.5px] font-semibold">{handle}</p>
              <p className="text-[9.5px] text-muted-foreground">Original audio</p>
            </div>
            <MoreHorizontal className="ml-auto size-4 text-muted-foreground" aria-hidden />
          </div>
          <MediaFrame media={media} aspect="1 / 1" rounded="rounded-none" />
          <div className="flex items-center gap-3 px-2.5 py-2 text-foreground" aria-hidden>
            <Heart className="size-4" />
            <MessageCircle className="size-4" />
            <Send className="size-4" />
            <Bookmark className="ml-auto size-4" />
          </div>
          <p className="px-2.5 pb-3 text-[10.5px] leading-relaxed">
            <span className="font-semibold">{handle}</span>{" "}
            {text.length > 0 ? (
              text.length > 125 ? (
                <>
                  {text.slice(0, 125)}
                  <span className="text-muted-foreground"> more</span>
                </>
              ) : (
                text
              )
            ) : (
              <span className="text-muted-foreground">Your caption appears here.</span>
            )}
          </p>
        </div>
      )}

      {platform === "facebook" && (
        <div className="overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10">
          <div className="flex items-center gap-2 px-3 py-2.5">
            <Avatar account={account} size={30} />
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold">{account.name || handle}</p>
              <p className="text-[9.5px] text-muted-foreground">Just now · Public</p>
            </div>
            <MoreHorizontal className="ml-auto size-4 text-muted-foreground" aria-hidden />
          </div>
          <p className="whitespace-pre-wrap px-3 pb-2.5 text-[11px] leading-relaxed">
            {text.length > 0 ? (
              text.length > 220 ? `${text.slice(0, 220)}… See more` : text
            ) : (
              <span className="text-muted-foreground">Your post text appears here.</span>
            )}
          </p>
          <MediaFrame media={media} aspect="1.91 / 1" rounded="rounded-none" />
          <div className="flex items-center justify-around border-t border-border px-2 py-1.5 text-[10.5px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <ThumbsUp className="size-3.5" aria-hidden /> Like
            </span>
            <span className="flex items-center gap-1.5">
              <MessageCircle className="size-3.5" aria-hidden /> Comment
            </span>
            <span className="flex items-center gap-1.5">
              <Share2 className="size-3.5" aria-hidden /> Share
            </span>
          </div>
        </div>
      )}

      {platform === "tiktok" && (
        <div className="relative overflow-hidden rounded-lg bg-black ring-1 ring-foreground/10">
          <div className="relative aspect-[9/16] w-full">
            {media[0] ? (
              media[0].kind === "video" || media[0].mimeType.startsWith("video/") ? (
                <video
                  src={media[0].url}
                  className="size-full object-cover"
                  muted
                  playsInline
                  aria-label="Vertical video preview"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={media[0].url} alt="" className="size-full object-cover" />
              )
            ) : (
              <div className="flex size-full items-center justify-center bg-neutral-900">
                <span className="text-[10.5px] text-neutral-400">Vertical video required</span>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2.5 pt-10 text-white">
              <p className="text-[11px] font-semibold">@{handle}</p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-white/90">
                {text.length > 100 ? `${text.slice(0, 100)}…` : text || "Your caption appears here."}
              </p>
              <p className="mt-1.5 flex items-center gap-1 text-[9.5px] text-white/70">
                <Music2 className="size-3" aria-hidden /> Original audio
              </p>
            </div>
            <div className="absolute bottom-14 right-2 flex flex-col items-center gap-3 text-white">
              <Heart className="size-5" aria-hidden />
              <MessageCircle className="size-5" aria-hidden />
              <Bookmark className="size-5" aria-hidden />
              <Share2 className="size-5" aria-hidden />
            </div>
          </div>
        </div>
      )}

      {platform === "youtube" && (
        <div className="overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10">
          <MediaFrame media={media} aspect="16 / 9" rounded="rounded-none" />
          <div className="flex gap-2 p-2.5">
            <Avatar account={account} size={24} />
            <div className="min-w-0">
              <p className="line-clamp-2 text-[11px] font-semibold leading-snug">
                {title || text.split("\n")[0] || "Your video title"}
              </p>
              <p className="mt-0.5 text-[9.5px] text-muted-foreground">{account.name || handle}</p>
              <p className="text-[9.5px] text-muted-foreground">Just now</p>
            </div>
          </div>
          <p className="line-clamp-2 px-2.5 pb-3 text-[10px] leading-relaxed text-muted-foreground">
            {text || "Your description appears here."}
          </p>
        </div>
      )}

      {platform === "linkedin" && (
        <div className="overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10">
          <div className="flex items-start gap-2 p-3">
            <Avatar account={account} size={36} />
            <div className="min-w-0">
              <p className="truncate text-[11.5px] font-semibold">{account.name || handle}</p>
              <p className="truncate text-[9.5px] text-muted-foreground">Your headline · 1st</p>
              <p className="text-[9.5px] text-muted-foreground">now · Public</p>
            </div>
            <MoreHorizontal className="ml-auto size-4 text-muted-foreground" aria-hidden />
          </div>
          <p className="whitespace-pre-wrap px-3 pb-2.5 text-[11px] leading-relaxed">
            {text.length > 210 ? (
              <>
                {text.slice(0, 210)}
                <span className="text-muted-foreground"> …see more</span>
              </>
            ) : (
              text || <span className="text-muted-foreground">Your post appears here.</span>
            )}
          </p>
          <MediaFrame media={media} aspect="1.91 / 1" rounded="rounded-none" />
          <div className="flex items-center gap-4 border-t border-border px-3 py-2 text-[10px] font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <ThumbsUp className="size-3.5" aria-hidden /> Like
            </span>
            <span className="flex items-center gap-1.5">
              <MessageCircle className="size-3.5" aria-hidden /> Comment
            </span>
            <span className="flex items-center gap-1.5">
              <Repeat2 className="size-3.5" aria-hidden /> Repost
            </span>
            <span className="flex items-center gap-1.5">
              <Send className="size-3.5" aria-hidden /> Send
            </span>
          </div>
        </div>
      )}

      {platform === "threads" && (
        <div className="rounded-lg bg-card p-3 ring-1 ring-foreground/10">
          <div className="flex gap-2.5">
            <div className="flex flex-col items-center">
              <Avatar account={account} size={30} />
              <span className="mt-1 w-px flex-1 bg-border" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-[11.5px] font-semibold">{handle}</p>
                <p className="text-[10px] text-muted-foreground">now</p>
                <MoreHorizontal className="ml-auto size-3.5 text-muted-foreground" aria-hidden />
              </div>
              <p className="mt-0.5 whitespace-pre-wrap text-[11.5px] leading-relaxed">
                {text || <span className="text-muted-foreground">Say something worth replying to.</span>}
              </p>
              {media.length > 0 && (
                <MediaFrame media={media} aspect="4 / 5" className="mt-2 rounded-md" />
              )}
              <div className="mt-2 flex items-center gap-3 text-muted-foreground" aria-hidden>
                <Heart className="size-3.5" />
                <MessageCircle className="size-3.5" />
                <Repeat2 className="size-3.5" />
                <Send className="size-3.5" />
              </div>
              <p className="mt-1.5 text-[10px] text-muted-foreground">
                Replies you post are published as new posts with a reply reference.
              </p>
            </div>
          </div>
        </div>
      )}

      {platform === "whatsapp" && (
        <div className="rounded-lg bg-[#efeae2] p-3 ring-1 ring-foreground/10">
          <div className="ml-auto max-w-[88%] rounded-lg rounded-tr-sm bg-[#d9fdd3] p-2">
            {media.length > 0 && (
              <MediaFrame media={media} aspect="4 / 5" className="mb-1.5 rounded-md" />
            )}
            <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-[#111b21]">
              {text || <span className="text-[#667781]">Your message appears here.</span>}
            </p>
            <p className="mt-1 text-right text-[9px] text-[#667781] numeral">now · delivered</p>
          </div>
          <p className="mt-2 text-[9.5px] leading-relaxed text-[#667781]">
            Set the recipient under Message settings on the WhatsApp card in Accounts; outside the 24-hour window an approved template is required.
          </p>
        </div>
      )}

      <p className="mt-2 text-center text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground">
        Simulated preview · {spec.label}
      </p>
    </div>
  );

  return frame;
}
