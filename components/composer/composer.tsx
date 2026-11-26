"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  CircleAlert,
  ImagePlus,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PlatformIcon } from "@/components/platform-badge";
import { PlatformPreview, type PreviewMedia } from "@/components/previews/platform-preview";
import { MediaUploader } from "@/components/media-uploader";
import type { SerializedMedia } from "@/lib/media-library";
import { getPlatform, isPlatform, validateCaption, type Platform } from "@/lib/platforms";
import { deletePost, savePost, type SavePostResult } from "@/app/dashboard/actions/posts";
import { disconnectAccount } from "@/app/dashboard/actions/connections";
import { ConfirmForm } from "@/components/confirm-form";

export interface ComposerConnection {
  id: string;
  platform: string;
  handle: string;
  displayName: string;
  status: string;
}

export interface ComposerInitial {
  id: string;
  title: string;
  content: string;
  scheduledAt: string | null;
  targets: Array<{ platform: string; connectionId: string | null; caption: string }>;
  mediaIds: string[];
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function Composer({
  connections,
  media,
  initial,
  jobsConfigured,
}: {
  connections: ComposerConnection[];
  media: SerializedMedia[];
  initial?: ComposerInitial;
  jobsConfigured: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [captions, setCaptions] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    initial?.targets.forEach((target) => {
      if (target.caption) map[target.platform] = target.caption;
    });
    return map;
  });
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const fromInitial = initial?.targets
      .map((target) => target.connectionId)
      .filter((id): id is string => Boolean(id));
    if (fromInitial && fromInitial.length > 0) return fromInitial;
    return connections.slice(0, 1).map((connection) => connection.id);
  });
  const [mediaIds, setMediaIds] = useState<string[]>(initial?.mediaIds ?? []);
  const [scheduledAt, setScheduledAt] = useState(toLocalInput(initial?.scheduledAt ?? null));
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [tab, setTab] = useState<string>("shared");
  const [busy, setBusy] = useState<"draft" | "schedule" | "now" | null>(null);
  const [result, setResult] = useState<SavePostResult | null>(null);

  const selectedConnections = useMemo(
    () => connections.filter((connection) => selectedIds.includes(connection.id)),
    [connections, selectedIds],
  );

  const selectedPlatforms = useMemo(
    () =>
      [...new Set(selectedConnections.map((connection) => connection.platform))].filter(isPlatform) as Platform[],
    [selectedConnections],
  );

  const activePlatform: Platform | null = isPlatform(tab)
    ? tab
    : (selectedPlatforms[0] ?? null);

  const activeCaption = activePlatform ? (captions[activePlatform] ?? content) : content;

  const selectedMedia = media.filter((asset) => mediaIds.includes(asset.id));
  const previewMedia: PreviewMedia[] = selectedMedia.map((asset) => ({
    url: asset.url,
    mimeType: asset.mimeType,
    kind: asset.kind,
  }));

  const activeConnection = selectedConnections.find(
    (connection) => connection.platform === activePlatform,
  );
  const activeSpec = activePlatform ? getPlatform(activePlatform) : null;

  const toggleConnection = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  const toggleMedia = (id: string) => {
    setMediaIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id].slice(0, 10),
    );
  };

  const setActiveCaption = (value: string) => {
    if (!isPlatform(tab)) {
      setContent(value);
      return;
    }
    setCaptions((current) => ({ ...current, [tab]: value }));
  };

  const submit = async (mode: "draft" | "schedule" | "now") => {
    if (mode !== "draft" && selectedIds.length === 0) {
      toast.error("Choose at least one account.");
      return;
    }
    if (mode === "schedule" && !scheduledAt) {
      toast.error("Pick a date and time first.");
      return;
    }

    setBusy(mode);
    setResult(null);
    try {
      const response = await savePost({
        postId: initial?.id,
        title,
        content,
        captions,
        connectionIds: selectedIds,
        mediaIds,
        scheduledAt: mode === "schedule" ? new Date(scheduledAt).toISOString() : null,
        mode,
      });
      setResult(response);
      if (!response.ok) {
        toast.error(response.error);
        return;
      }
      toast.success(response.message);
      if (response.warnings.length > 0) {
        response.warnings.forEach((warning) => toast.warning(warning));
      }
      if (mode !== "draft") router.refresh();
    } finally {
      setBusy(null);
    }
  };

  const preset = (hours: number) => {
    const date = new Date(Date.now() + hours * 60 * 60 * 1000);
    const pad = (value: number) => String(value).padStart(2, "0");
    setScheduledAt(
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
        date.getMinutes(),
      )}`,
    );
  };

  const presetTomorrow = () => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(9, 0, 0, 0);
    const pad = (value: number) => String(value).padStart(2, "0");
    setScheduledAt(
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T09:00`,
    );
  };

  const platformValidation = selectedPlatforms.map((platform) => {
    const caption = captions[platform] ?? content;
    return { platform, ...validateCaption(platform, caption) };
  });

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        {connections.length === 0 && (
          <div className="rounded-xl border border-[var(--warn-ink)]/25 bg-[var(--warn-soft)] p-4 text-[12.5px] text-[var(--warn-ink)]">
            <p className="font-medium">No channel connected</p>
            <p className="mt-1 leading-relaxed">
              You can still draft text, but publishing needs an active account.{" "}
              <Link href="/dashboard/accounts/connect" className="underline underline-offset-2">
                Connect a platform
              </Link>
              .
            </p>
          </div>
        )}

        <section className="surface p-4">
          <div className="flex items-center justify-between">
            <p className="label-caps">Media</p>
            <button
              type="button"
              onClick={() => setShowMediaPicker((value) => !value)}
              className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground hover:text-foreground"
            >
              <ImagePlus className="size-3.5" aria-hidden />
              {showMediaPicker ? "Hide uploader" : "Upload"}
            </button>
          </div>

          {showMediaPicker && <MediaUploader className="mt-3" compact />}

          {media.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-muted-foreground">
              No media yet. Upload an image or video, or continue with a text-only post where the
              platform allows it.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {media.slice(0, 18).map((asset) => {
                const selected = mediaIds.includes(asset.id);
                const position = mediaIds.indexOf(asset.id);
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => toggleMedia(asset.id)}
                    className={cn(
                      "group relative aspect-square overflow-hidden rounded-md ring-1 transition-all",
                      selected ? "ring-2 ring-[var(--accent-ink)]" : "ring-foreground/10 hover:ring-foreground/25",
                    )}
                    aria-pressed={selected}
                    aria-label={`${selected ? "Remove" : "Select"} ${asset.filename}`}
                  >
                    {asset.kind === "video" ? (
                      <video src={asset.url} className="size-full object-cover" muted aria-hidden />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={asset.url} alt="" className="size-full object-cover" />
                    )}
                    {selected && (
                      <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-[var(--accent-ink)] text-[9px] font-bold text-white">
                        {position + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {mediaIds.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedMedia.map((asset) => (
                <span
                  key={asset.id}
                  className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                >
                  {asset.filename.slice(0, 22)}
                  <button type="button" onClick={() => toggleMedia(asset.id)} aria-label="Remove media">
                    <X className="size-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="surface p-4">
          <Label htmlFor="post-title" className="label-caps">
            Internal title
          </Label>
          <Input
            id="post-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Campaign or working title (never published)"
            className="mt-1.5 h-8"
          />

          <p className="label-caps mt-4">Publish to</p>
          {connections.length === 0 ? (
            <p className="mt-1.5 text-[11.5px] text-muted-foreground">
              No accounts available.{" "}
              <Link href="/dashboard/accounts/connect" className="underline underline-offset-2">
                Connect one
              </Link>
              .
            </p>
          ) : (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {connections.map((connection) => {
                const spec = getPlatform(connection.platform);
                const selected = selectedIds.includes(connection.id);
                return (
                  <button
                    key={connection.id}
                    type="button"
                    onClick={() => toggleConnection(connection.id)}
                    aria-pressed={selected}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11.5px] transition-colors",
                      selected
                        ? "border-[var(--accent-ink)]/40 bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                        : "border-border text-foreground/70 hover:border-input",
                    )}
                  >
                    <PlatformIcon platform={connection.platform} size={18} />
                    <span className="font-medium">{spec?.label ?? connection.platform}</span>
                    <span className="max-w-[9rem] truncate text-muted-foreground">
                      {connection.handle ? `@${connection.handle.replace(/^@/, "")}` : connection.status}
                    </span>
                    {selected && <Check className="size-3" aria-hidden />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-4 flex items-center gap-1 overflow-x-auto border-b border-border pb-0 no-scrollbar">
            <button
              type="button"
              onClick={() => setTab("shared")}
              className={cn(
                "relative shrink-0 px-2.5 pb-2 pt-1 text-[12px] transition-colors",
                tab === "shared" ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Shared caption
              {tab === "shared" && <span className="absolute inset-x-1 -bottom-px h-[2px] bg-[var(--accent-ink)]" />}
            </button>
            {selectedPlatforms.map((platform) => (
              <button
                key={platform}
                type="button"
                onClick={() => setTab(platform)}
                className={cn(
                  "relative flex shrink-0 items-center gap-1.5 px-2.5 pb-2 pt-1 text-[12px] transition-colors",
                  tab === platform ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <PlatformIcon platform={platform} size={16} />
                {getPlatform(platform)?.label}
                {captions[platform] !== undefined && (
                  <span className="size-1.5 rounded-full bg-[var(--accent-ink)]" aria-label="Platform override" />
                )}
                {tab === platform && <span className="absolute inset-x-1 -bottom-px h-[2px] bg-[var(--accent-ink)]" />}
              </button>
            ))}
          </div>

          <Textarea
            value={activeCaption}
            onChange={(event) => setActiveCaption(event.target.value)}
            rows={7}
            placeholder={
              isPlatform(tab)
                ? `Caption for ${getPlatform(tab)?.label}. Overrides the shared caption.`
                : "Write the caption. It is used on every selected platform unless you override it."
            }
            className="mt-3 min-h-36 resize-y text-[13px] leading-relaxed"
            aria-label="Post caption"
          />

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>
              {isPlatform(tab)
                ? `${getPlatform(tab)?.label} override`
                : "Applies to every selected platform"}
            </span>
            {activeSpec && (
              <span
                className={cn(
                  "numeral",
                  activeCaption.length > activeSpec.limits.caption && "font-semibold text-[var(--danger-ink)]",
                )}
              >
                {activeCaption.length.toLocaleString()} / {activeSpec.limits.caption.toLocaleString()}
              </span>
            )}
          </div>

          {isPlatform(tab) && captions[tab] !== undefined && (
            <button
              type="button"
              onClick={() =>
                setCaptions((current) => {
                  const next = { ...current };
                  delete next[tab];
                  return next;
                })
              }
              className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <Trash2 className="size-3" aria-hidden /> Remove override
            </button>
          )}

          {platformValidation.some((entry) => entry.errors.length > 0 || entry.warnings.length > 0) && (
            <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
              {platformValidation.flatMap((entry) =>
                [...entry.errors, ...entry.warnings].map((message, index) => (
                  <li
                    key={`${entry.platform}-${index}`}
                    className={cn(
                      "flex gap-1.5 text-[11.5px] leading-relaxed",
                      entry.errors.length > index
                        ? "text-[var(--danger-ink)]"
                        : "text-muted-foreground",
                    )}
                  >
                    <CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                    {getPlatform(entry.platform)?.label}: {message}
                  </li>
                )),
              )}
            </ul>
          )}
        </section>

        <section className="surface p-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="size-3.5 text-muted-foreground" aria-hidden />
            <p className="label-caps">Schedule</p>
            {!jobsConfigured && (
              <span className="ml-auto rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--warn-ink)]">
                Jobs not configured
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input
              type="datetime-local"
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
              className="h-8 w-auto text-[12px]"
              aria-label="Scheduled date and time"
            />
            <Button type="button" variant="outline" size="sm" onClick={() => preset(1)}>
              +1 hour
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={presetTomorrow}>
              Tomorrow 9am
            </Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => submit("draft")}
              disabled={busy !== null}
            >
              {busy === "draft" && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              Save draft
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => submit("schedule")}
              disabled={busy !== null}
            >
              {busy === "schedule" && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              Schedule
            </Button>
            <Button
              type="button"
              size="lg"
              onClick={() => submit("now")}
              disabled={busy !== null}
              className="ml-auto"
            >
              {busy === "now" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Send className="size-3.5" aria-hidden />
              )}
              Publish now
            </Button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Scheduling stores the time in PostgreSQL and hands execution to background jobs. SOCIALIQ
            never reports a post as published without a provider confirmation.
          </p>

          {initial?.id && (
            <div className="mt-3 flex justify-end border-t border-border pt-2">
              <ConfirmForm
                action={async (formData) => {
                  await deletePost(formData);
                  router.push("/dashboard/calendar");
                }}
                fields={{ postId: initial.id }}
                title="Delete this post?"
                description="The post, its per-platform captions and its schedule are removed. Published posts cannot be deleted this way."
                confirmLabel="Delete post"
                destructive
                className="text-[11.5px] text-destructive hover:underline"
              >
                Delete this post
              </ConfirmForm>
            </div>
          )}
        </section>

        {result && !result.ok && result.details && (
          <div className="rounded-xl border border-[var(--danger-ink)]/20 bg-[var(--danger-soft)] p-4">
            <p className="text-[12.5px] font-medium text-[var(--danger-ink)]">{result.error}</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] text-[var(--danger-ink)]/90">
              {result.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          </div>
        )}
        {result && result.ok && result.warnings.length > 0 && (
          <div className="rounded-xl border border-[var(--warn-ink)]/25 bg-[var(--warn-soft)] p-4">
            <p className="text-[12px] font-medium text-[var(--warn-ink)]">Saved with notes</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-[var(--warn-ink)]/90">
              {result.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <aside className="xl:sticky xl:top-20 xl:h-fit">
        <div className="mb-2 flex items-center justify-between">
          <p className="label-caps">Live preview</p>
          <Link href="/dashboard/accounts" className="text-[11px] text-muted-foreground hover:text-foreground">
            Manage accounts
          </Link>
        </div>

        {selectedPlatforms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 px-5 py-12 text-center">
            <Sparkles className="mx-auto mb-2 size-5 text-muted-foreground" aria-hidden />
            <p className="text-[12.5px] font-medium">Select an account to preview</p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">
              Each network renders your post differently. The preview updates as you type.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-1">
              {selectedPlatforms.map((platform) => (
                <button
                  key={platform}
                  type="button"
                  onClick={() => setTab(platform)}
                  aria-pressed={activePlatform === platform}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors",
                    activePlatform === platform
                      ? "border-foreground/20 bg-muted font-medium"
                      : "border-transparent text-muted-foreground hover:bg-muted/60",
                  )}
                >
                  <PlatformIcon platform={platform} size={16} />
                  {getPlatform(platform)?.label}
                </button>
              ))}
            </div>

            {activePlatform && (
              <PlatformPreview
                platform={activePlatform}
                caption={activeCaption}
                title={title}
                media={previewMedia}
                account={{
                  name: activeConnection?.displayName || activeConnection?.handle || "Your account",
                  handle: activeConnection?.handle || "your.account",
                }}
              />
            )}

            {activeSpec && (
              <div className="mt-3 rounded-lg border border-border bg-card p-3">
                <p className="label-caps mb-1.5">Constraints</p>
                <ul className="space-y-1 text-[11px] leading-relaxed text-muted-foreground">
                  <li>{activeSpec.limits.caption.toLocaleString()} characters · {activeSpec.limits.hashtags} hashtags</li>
                  <li>{activeSpec.limits.maxImages} media · {activeSpec.limits.aspectRatios.join(" / ")}</li>
                  <li>{activeSpec.notes[0]}</li>
                </ul>
              </div>
            )}

            {activeConnection && activeConnection.status !== "active" && (
              <div className="mt-2 flex items-start gap-2 rounded-lg bg-[var(--warn-soft)] px-3 py-2 text-[11px] leading-relaxed text-[var(--warn-ink)]">
                <CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                This account is {activeConnection.status}. The provider will reject publishing until
                the connection is active.{" "}
                <form action={disconnectAccount} className="ml-1">
                  <input type="hidden" name="connectionId" value={activeConnection.id} />
                  <button type="submit" className="underline underline-offset-2">
                    Remove
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
