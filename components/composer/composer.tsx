"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  CircleAlert,
  Copy,
  Hash,
  ImagePlus,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Wand2,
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
import { MediaUploader, type UploadedAsset } from "@/components/media-uploader";
import type { SerializedMedia } from "@/lib/media-library";
import { getPlatform, isPlatform, validateCaption, type Platform } from "@/lib/platforms";
import { deletePost, savePost, type SavePostResult } from "@/app/dashboard/actions/posts";
import { deleteMedia } from "@/app/dashboard/actions/media";
import { disconnectAccount } from "@/app/dashboard/actions/connections";
import { runComposerAi } from "@/app/dashboard/actions/ai-content";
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

function ComposerSection({
  step,
  title,
  description,
  action,
  children,
}: {
  step: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[10.5px] font-medium numeral text-muted-foreground">
            {step}
          </span>
          <div className="min-w-0">
            <p className="label-caps">{title}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{description}</p>
          </div>
        </div>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Composer({
  connections,
  media,
  initial,
  schedulerConfigured,
}: {
  connections: ComposerConnection[];
  media: SerializedMedia[];
  initial?: ComposerInitial;
  schedulerConfigured: boolean;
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
    const preferred = connections.find((connection) => connection.status === "active") ?? connections[0];
    return preferred ? [preferred.id] : [];
  });
  const [mediaIds, setMediaIds] = useState<string[]>(initial?.mediaIds ?? []);
  // Assets uploaded in this session, so the preview updates before the server
  // round-trip that adds them to the library props lands.
  const [uploadedMedia, setUploadedMedia] = useState<SerializedMedia[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [scheduledAt, setScheduledAt] = useState(toLocalInput(initial?.scheduledAt ?? null));
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [tab, setTab] = useState<string>("shared");
  const [busy, setBusy] = useState<"draft" | "schedule" | "now" | null>(null);
  const [result, setResult] = useState<SavePostResult | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [aiPanel, setAiPanel] = useState<"generate" | "enhance" | null>(null);
  const [aiBusy, setAiBusy] = useState<"caption" | "enhance" | "hashtags" | "title" | null>(null);
  const [aiBrief, setAiBrief] = useState("");
  const [aiTone, setAiTone] = useState("");
  const [aiIncludeTags, setAiIncludeTags] = useState(true);
  const [aiOptions, setAiOptions] = useState<string[]>([]);
  const [aiTask, setAiTask] = useState<"caption" | "enhance" | "hashtags" | null>(null);
  const [aiModel, setAiModel] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [titleOptions, setTitleOptions] = useState<string[]>([]);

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

  const library = useMemo(() => {
    const known = new Set(media.map((asset) => asset.id));
    return [...media, ...uploadedMedia.filter((asset) => !known.has(asset.id))];
  }, [media, uploadedMedia]);

  const selectedMedia = library.filter((asset) => mediaIds.includes(asset.id));
  // One asset is previewed at a time: the one the user picked, else the first
  // selected item, so attaching media always shows something in the preview.
  const previewAsset = selectedMedia.find((asset) => asset.id === previewId) ?? selectedMedia[0] ?? null;
  const previewMedia: PreviewMedia[] = previewAsset
    ? [{ url: previewAsset.url, mimeType: previewAsset.mimeType, kind: previewAsset.kind }]
    : [];

  const activeConnection = selectedConnections.find(
    (connection) => connection.platform === activePlatform,
  );
  const activeSpec = activePlatform ? getPlatform(activePlatform) : null;

  const toggleConnection = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  const selectMedia = (id: string) => {
    // Clicking an unselected item attaches it and previews it; clicking another
    // selected item switches the preview; clicking the preview itself detaches.
    if (!mediaIds.includes(id)) {
      setMediaIds((current) => [...current, id].slice(0, 10));
      setPreviewId(id);
      return;
    }
    if (previewId !== id) {
      setPreviewId(id);
      return;
    }
    setMediaIds((current) => current.filter((value) => value !== id));
  };

  const toggleMedia = (id: string) => {
    setMediaIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id].slice(0, 10),
    );
  };

  const deleteAsset = async (formData: FormData) => {
    const id = String(formData.get("mediaId") ?? "");
    // Detach locally first: the server action refreshes the library props, but the
    // selection must not keep pointing at a file that is being removed.
    setUploadedMedia((current) => current.filter((asset) => asset.id !== id));
    setMediaIds((current) => current.filter((value) => value !== id));
    setPreviewId((current) => (current === id ? null : current));
    await deleteMedia(formData);
    router.refresh();
  };

  const handleUploaded = (assets: UploadedAsset[]) => {
    const createdAt = new Date().toISOString();
    setUploadedMedia((current) => [
      ...assets.map((asset) => ({ ...asset, createdAt })),
      ...current,
    ]);
    setMediaIds((current) => {
      const next = [...current];
      for (const asset of assets) if (!next.includes(asset.id)) next.push(asset.id);
      return next.slice(0, 10);
    });
    if (assets[0]) setPreviewId(assets[0].id);
  };

  const setActiveCaption = (value: string) => {
    if (!isPlatform(tab)) {
      setContent(value);
      return;
    }
    setCaptions((current) => ({ ...current, [tab]: value }));
  };

  const runAi = async (task: "caption" | "enhance" | "hashtags" | "title") => {
    const platform = activePlatform;
    if (!platform) {
      toast.error("Select an account first so the AI knows the platform.");
      return;
    }
    setAiBusy(task);
    setAiError(null);
    if (task !== "title") {
      setAiOptions([]);
      setAiTask(task);
      setTitleOptions([]);
    }
    try {
      const response = await runComposerAi({
        task,
        platform,
        caption: activeCaption,
        brief: aiBrief || title,
        tone: aiTone || undefined,
        includeTags: aiIncludeTags,
        count: 3,
      });
      if (!response.ok) {
        setAiError(response.error);
        toast.error(response.error);
        return;
      }
      setAiModel(response.model);
      if (task === "title") {
        setTitleOptions(response.variants);
      } else {
        setAiOptions(response.variants);
      }
    } finally {
      setAiBusy(null);
    }
  };

  const applyAiOption = (text: string, task: "caption" | "enhance" | "hashtags") => {
    if (task === "hashtags") {
      setActiveCaption(`${activeCaption.trimEnd()}${activeCaption.trim() ? "\n\n" : ""}${text}`);
    } else {
      setActiveCaption(text);
    }
    setAiPanel(null);
    setAiOptions([]);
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
        postId: initial?.id || undefined,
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
      if (mode !== "draft") {
        // A new post has been scheduled or sent, so the composer starts clean for
        // the next one. Editing keeps its media: re-saving an emptied form would
        // otherwise strip the media off the post that already exists.
        if (!initial?.id) {
          setMediaIds([]);
          setPreviewId(null);
        }
        router.refresh();
      }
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

  const blockingErrors = platformValidation.flatMap((entry) => entry.errors);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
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

        <ComposerSection
          step="1"
          title="Channels"
          description="Pick the accounts this post goes to. Each one is validated separately."
          action={
            <span className="shrink-0 text-[10.5px] text-muted-foreground">
              {selectedIds.length} selected
            </span>
          }
        >
          {connections.length === 0 ? (
            <p className="text-[11.5px] text-muted-foreground">
              No accounts available.{" "}
              <Link href="/dashboard/accounts/connect" className="underline underline-offset-2">
                Connect one
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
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
        </ComposerSection>

        <ComposerSection
          step="2"
          title="Content"
          description="Write the master caption once, then override only where a network needs it."
          action={
            <div className="flex shrink-0 items-center gap-2">
              {Object.keys(captions).length > 0 && (
                <button
                  type="button"
                  onClick={() => setCaptions({})}
                  className="text-[10.5px] text-muted-foreground hover:text-foreground"
                >
                  Clear overrides
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(activeCaption);
                  setCopiedCaption(true);
                  setTimeout(() => setCopiedCaption(false), 1600);
                }}
                disabled={!activeCaption.trim()}
                className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                {copiedCaption ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                {copiedCaption ? "Copied" : "Copy"}
              </button>
            </div>
          }
        >
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="post-title" className="label-caps">
              Internal title
            </Label>
            <button
              type="button"
              onClick={() => runAi("title")}
              disabled={aiBusy !== null || (!activeCaption.trim() && !title.trim())}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            >
              {aiBusy === "title" ? (
                <Loader2 className="size-3 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="size-3" aria-hidden />
              )}
              Suggest with AI
            </button>
          </div>
          <Input
            id="post-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Campaign or working title (never published)"
            className="mt-1.5 h-8"
          />
          {titleOptions.length > 0 && (
            <div className="mt-2 rounded-lg border border-border p-2">
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                  Suggested titles
                </p>
                <button
                  type="button"
                  onClick={() => setTitleOptions([])}
                  className="text-[10.5px] text-muted-foreground hover:text-foreground"
                >
                  Dismiss
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {titleOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setTitle(option);
                      setTitleOptions([]);
                    }}
                    className="rounded-md border border-border px-2 py-1 text-left text-[11.5px] transition-colors hover:bg-muted"
                  >
                    {option}
                  </button>
                ))}
              </div>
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

          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
            <span className="label-caps mr-1">AI</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setAiPanel(aiPanel === "generate" ? null : "generate");
                setAiError(null);
              }}
              disabled={aiBusy !== null}
            >
              <Wand2 className="size-3" aria-hidden /> Generate
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setAiPanel("enhance");
                setAiError(null);
              }}
              disabled={!activeCaption.trim() || aiBusy !== null}
            >
              <Sparkles className="size-3" aria-hidden /> Enhance
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => runAi("hashtags")}
              disabled={!activeCaption.trim() || aiBusy !== null}
            >
              <Hash className="size-3" aria-hidden /> Hashtags
            </Button>
            {aiBusy && aiBusy !== "title" && (
              <Loader2 className="size-3 animate-spin text-muted-foreground" aria-hidden />
            )}
          </div>

          {aiPanel && (
            <div className="mt-2 rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-[11px] text-muted-foreground">
                {aiPanel === "generate"
                  ? "Describe the post — the AI writes caption options for this platform."
                  : "The AI rewrites the current caption without changing its facts."}
              </p>
              <Input
                value={aiBrief}
                onChange={(event) => setAiBrief(event.target.value)}
                placeholder={
                  aiPanel === "generate" ? "What is this post about?" : "Optional: what should change?"
                }
                className="mt-1.5 h-8 text-[12px]"
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <Input
                  value={aiTone}
                  onChange={(event) => setAiTone(event.target.value)}
                  placeholder="Tone (optional)"
                  className="h-7 w-36 text-[11.5px]"
                />
                <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={aiIncludeTags}
                    onChange={(event) => setAiIncludeTags(event.target.checked)}
                    className="size-3 accent-[var(--accent-ink)]"
                  />
                  Include hashtags
                </label>
                <div className="ml-auto flex items-center gap-1.5">
                  <Button type="button" variant="ghost" size="sm" className="h-7" onClick={() => setAiPanel(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7"
                    onClick={() => runAi(aiPanel === "generate" ? "caption" : "enhance")}
                    disabled={aiBusy !== null}
                  >
                    {aiBusy ? (
                      <Loader2 className="size-3 animate-spin" aria-hidden />
                    ) : (
                      <Sparkles className="size-3" aria-hidden />
                    )}
                    Run
                  </Button>
                </div>
              </div>
            </div>
          )}

          {aiError && (
            <p className="mt-2 rounded-md bg-[var(--warn-soft)] px-2.5 py-2 text-[11.5px] leading-relaxed text-[var(--warn-ink)]">
              {aiError}
            </p>
          )}

          {aiOptions.length > 0 && (
            <div className="mt-2 rounded-lg border border-border p-2">
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                  Options{aiModel ? ` · ${aiModel}` : ""}
                </p>
                <button
                  type="button"
                  onClick={() => setAiOptions([])}
                  className="text-[10.5px] text-muted-foreground hover:text-foreground"
                >
                  Dismiss
                </button>
              </div>
              <div className="space-y-1.5">
                {aiOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => applyAiOption(option, aiTask ?? "caption")}
                    className="block w-full rounded-md border border-border px-2 py-1.5 text-left transition-colors hover:bg-muted"
                  >
                    <span className="line-clamp-4 whitespace-pre-wrap text-[12px] leading-relaxed">
                      {option}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </ComposerSection>

        <ComposerSection
          step="3"
          title="Media"
          description="Attach up to ten items. Each network's limits are checked before publishing."
          action={
            <button
              type="button"
              onClick={() => setShowMediaPicker((value) => !value)}
              className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-muted-foreground hover:text-foreground"
            >
              <ImagePlus className="size-3.5" aria-hidden />
              {showMediaPicker ? "Hide uploader" : "Upload"}
            </button>
          }
        >
          {showMediaPicker && (
            <MediaUploader className="mb-3" compact onUploaded={handleUploaded} />
          )}

          {library.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-muted-foreground">
              No media yet. Upload an image or video, or continue with a text-only post where the
              platform allows it.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {library.slice(0, 18).map((asset) => {
                const selected = mediaIds.includes(asset.id);
                const position = mediaIds.indexOf(asset.id);
                const isPreview = previewAsset?.id === asset.id;
                return (
                  <div
                    key={asset.id}
                    className={cn(
                      "group relative aspect-square overflow-hidden rounded-md ring-1 transition-all",
                      selected ? "ring-2 ring-[var(--accent-ink)]" : "ring-foreground/10 hover:ring-foreground/25",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => selectMedia(asset.id)}
                      className="absolute inset-0 size-full"
                      aria-pressed={selected}
                      aria-label={`${selected ? (isPreview ? "Detach" : "Preview") : "Attach"} ${asset.filename}`}
                    >
                      {asset.kind === "video" ? (
                        <video src={asset.url} className="size-full object-cover" muted aria-hidden />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={asset.url} alt="" className="size-full object-cover" />
                      )}
                    </button>
                    {selected && (
                      <span className="pointer-events-none absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-[var(--accent-ink)] text-[9px] font-bold text-white">
                        {position + 1}
                      </span>
                    )}
                    {isPreview && (
                      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-[8.5px] font-medium uppercase tracking-[0.08em] text-white">
                        Preview
                      </span>
                    )}
                    <div className="absolute left-1 top-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      <ConfirmForm
                        action={deleteAsset}
                        fields={{ mediaId: asset.id }}
                        title="Delete this file?"
                        description={`${asset.filename} is removed from storage and detached from this post. Published posts keep their copy at the provider.`}
                        confirmLabel="Delete file"
                        destructive
                        className="flex size-5 items-center justify-center rounded bg-black/60 text-white hover:bg-black/80"
                      >
                        <Trash2 className="size-3" aria-hidden />
                      </ConfirmForm>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {mediaIds.length > 1 && (
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Click another thumbnail to preview it; click the previewed one to detach it.
            </p>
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
        </ComposerSection>

        <ComposerSection
          step="4"
          title="Schedule & publish"
          description={
            schedulerConfigured
              ? "The background scheduler publishes due posts, even when this tab is closed."
              : "Add Inngest keys so scheduled posts fire without the browser open."
          }
          action={
            <span
              className={cn(
                "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium",
                schedulerConfigured
                  ? "bg-[var(--success-soft)] text-[var(--success-ink)]"
                  : "bg-[var(--warn-soft)] text-[var(--warn-ink)]",
              )}
            >
              {schedulerConfigured ? "Automatic" : "No scheduler"}
            </span>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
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

          {selectedPlatforms.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Checks
                </p>
                <span className="text-[10.5px] text-muted-foreground numeral">
                  {platformValidation.filter((entry) => entry.errors.length === 0 && entry.warnings.length === 0).length}{" "}
                  / {platformValidation.length} ready
                </span>
              </div>
              <ul className="space-y-1.5">
              {platformValidation.map((entry) => {
                const messages = [...entry.errors, ...entry.warnings];
                const ready = messages.length === 0;
                return (
                  <li key={entry.platform} className="flex items-start gap-1.5 text-[11.5px] leading-relaxed">
                    {ready ? (
                      <Check className="mt-0.5 size-3 shrink-0 text-[var(--success-ink)]" aria-hidden />
                    ) : (
                      <CircleAlert
                        className={cn(
                          "mt-0.5 size-3 shrink-0",
                          entry.errors.length > 0 ? "text-[var(--danger-ink)]" : "text-[var(--warn-ink)]",
                        )}
                        aria-hidden
                      />
                    )}
                    <span className={entry.errors.length > 0 ? "text-[var(--danger-ink)]" : "text-muted-foreground"}>
                      <span className="font-medium text-foreground">{getPlatform(entry.platform)?.label}</span>{" "}
                      {ready ? "ready to publish" : messages.join(" · ")}
                    </span>
                  </li>
                );
              })}
              </ul>
            </div>
          )}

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
              <CalendarClock className="size-3.5" aria-hidden />
              Schedule
            </Button>
            <Button
              type="button"
              size="lg"
              onClick={() => submit("now")}
              disabled={busy !== null || blockingErrors.length > 0}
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
            SOCIALIQ never reports a post as published without a provider confirmation. Publishing
            results appear on the calendar.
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
        </ComposerSection>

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
                {activeConnection.status === "pending"
                  ? "Authorization for this account is still pending — the network has not confirmed the grant."
                  : `This account is ${activeConnection.status}.`}{" "}
                The provider will reject publishing until it is active.{" "}
                <Link href="/dashboard/accounts" className="underline underline-offset-2">
                  Check status
                </Link>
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
