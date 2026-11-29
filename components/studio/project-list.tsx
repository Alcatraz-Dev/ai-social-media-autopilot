"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Copy,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TemplatePreview } from "@/components/studio/template-preview";
import { IMAGE_TEMPLATES, VIDEO_TEMPLATES } from "@/lib/studio/template-catalog";
import { useTemplateUsage } from "@/lib/studio/template-usage";
import {
  createStudioProject,
  deleteStudioProject,
  duplicateStudioProject,
} from "@/app/dashboard/actions/studio";
import { documentIssues } from "@/lib/studio/quality";
import {
  createImageDocument,
  createVideoDocument,
  DEFAULT_IMAGE_CANVAS,
  DEFAULT_VIDEO_CANVAS,
  type StudioDocument,
} from "@/lib/studio/types";

export interface StudioProjectRow {
  id: string;
  name: string;
  kind: string;
  source: string;
  updatedAt: string;
  document: Record<string, unknown>;
  /** Last completed render: image URL, or the MP4 for a video project. */
  previewUrl: string | null;
  previewKind: string | null;
}

/**
 * Hover preview for video projects. The MP4 is only requested once a pointer
 * actually enters the card, so a grid of 24 projects does not download 24
 * videos; after that the element keeps its source and just plays / pauses.
 */
function ProjectVideoPreview({ url }: { url: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hovering = useRef(false);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  // The source is attached on the first hover, so playback has to wait for the
  // commit: calling play() on a src-less element is a rejected promise.
  useEffect(() => {
    if (!armed || !hovering.current) return;
    void videoRef.current?.play().catch(() => undefined);
  }, [armed]);

  const start = () => {
    if (failed) return;
    hovering.current = true;
    setArmed(true);
    const video = videoRef.current;
    if (!video || !video.getAttribute("src")) return;
    try {
      video.currentTime = 0;
    } catch {
      // Seeking before metadata is a no-op; playback still starts at 0.
    }
    void video.play().catch(() => undefined);
  };

  const stop = () => {
    hovering.current = false;
    videoRef.current?.pause();
  };

  return (
    <div
      className="absolute inset-0"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") start();
      }}
      onPointerLeave={stop}
    >
      <video
        ref={videoRef}
        src={armed ? url : undefined}
        muted
        loop
        playsInline
        preload="none"
        tabIndex={-1}
        aria-hidden
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onCanPlay={() => {
          if (hovering.current) void videoRef.current?.play().catch(() => undefined);
        }}
        onError={() => {
          setFailed(true);
          setArmed(false);
        }}
        className="pointer-events-none size-full object-cover"
      />

      {!armed && !failed && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <Film className="size-5" aria-hidden />
          <span className="text-[10px] uppercase tracking-[0.12em]">
            <span className="hidden [@media(hover:hover)]:inline">Hover to preview</span>
            <span className="inline [@media(hover:hover)]:hidden">Tap to open</span>
          </span>
        </div>
      )}

      {armed && !playing && !failed && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex size-9 items-center justify-center rounded-full border border-border bg-background/85 text-foreground shadow-sm backdrop-blur">
            <Play className="size-3.5 fill-current" aria-hidden />
          </span>
        </span>
      )}

      {failed && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <Film className="size-5" aria-hidden />
          <span className="text-[10px] uppercase tracking-[0.12em]">Preview unavailable</span>
        </div>
      )}
    </div>
  );
}

function details(project: StudioProjectRow) {
  const document = project.document as unknown as StudioDocument;
  if (!document || !document.kind) {
    return {
      size: "—",
      extra: "Empty composition",
      duration: null as number | null,
      layers: 0,
      warnings: 0,
    };
  }
  // The same checks the editor panel runs, so a bad layer is visible before the
  // project is opened rather than after.
  const warnings = documentIssues(document).length;
  if (document.kind === "image") {
    return {
      size: `${document.canvas.width}×${document.canvas.height}`,
      extra: `${document.elements.length} layer${document.elements.length === 1 ? "" : "s"}`,
      duration: null,
      layers: document.elements.length,
      warnings,
    };
  }
  return {
    size: `${document.canvas.width}×${document.canvas.height}`,
    extra: `${document.clips.length} clip${document.clips.length === 1 ? "" : "s"}`,
    duration: document.duration,
    layers: document.clips.length,
    warnings,
  };
}

function edited(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  if (sameDay) {
    return `Today, ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function ProjectList({
  projects,
  kind,
}: {
  projects: StudioProjectRow[];
  kind: "image" | "video";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const { saved, recent } = useTemplateUsage();

  const templatePool = kind === "video" ? VIDEO_TEMPLATES : IMAGE_TEMPLATES;
  const defaultCanvas =
    kind === "video"
      ? {
          width: DEFAULT_VIDEO_CANVAS.width,
          height: DEFAULT_VIDEO_CANVAS.height,
          background: "#101014",
        }
      : {
          width: DEFAULT_IMAGE_CANVAS.width,
          height: DEFAULT_IMAGE_CANVAS.height,
          background: "#f6f2ea",
        };

  // Saved first, then recently used, without duplicates.
  const quickPicks = Array.from(new Set([...saved, ...recent]))
    .flatMap((id) => {
      const found = templatePool.find((template) => template.id === id);
      return found ? [found] : [];
    })
    .slice(0, 6);

  const createFromTemplate = async (templateId: string) => {
    const template = templatePool.find((entry) => entry.id === templateId);
    if (!template) return;
    setBusy(`template:${templateId}`);
    try {
      const result = await createStudioProject({
        kind,
        name: template.name.slice(0, 120),
        source: "template",
        document: template.build({ canvas: defaultCanvas, businessName: "" }),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPickerOpen(false);
      router.push(`/dashboard/${kind === "video" ? "video-studio" : "post-studio"}/${result.id}`);
    } finally {
      setBusy(null);
    }
  };

  const create = async () => {
    setBusy("new");
    try {
      const document =
        kind === "video"
          ? createVideoDocument({
              width: DEFAULT_VIDEO_CANVAS.width,
              height: DEFAULT_VIDEO_CANVAS.height,
              background: "#101014",
            })
          : createImageDocument({
              width: DEFAULT_IMAGE_CANVAS.width,
              height: DEFAULT_IMAGE_CANVAS.height,
              background: "#f6f2ea",
            });
      const result = await createStudioProject({
        kind,
        name: kind === "video" ? "Untitled video" : "Untitled graphic",
        source: "studio",
        document,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.push(`/dashboard/${kind === "video" ? "video-studio" : "post-studio"}/${result.id}`);
    } finally {
      setBusy(null);
    }
  };

  const duplicate = async (id: string) => {
    setBusy(id);
    const result = await duplicateStudioProject(id);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Project duplicated");
    router.refresh();
  };

  const remove = async (id: string, name: string) => {
    if (!window.confirm(`Delete “${name}”? This cannot be undone.`)) return;
    setBusy(id);
    await deleteStudioProject(id);
    setBusy(null);
    toast.success("Project deleted");
    router.refresh();
  };

  const studioHref = kind === "video" ? "/dashboard/video-studio" : "/dashboard/post-studio";

  return (
    <section aria-label="Projects">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[15px] font-medium tracking-[-0.01em]">All projects</h2>
          <span className="text-[11px] text-muted-foreground numeral">
            {projects.length}
          </span>
          <span className="hidden items-center gap-1 text-[10.5px] text-muted-foreground sm:inline-flex">
            · autosaved
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
            <Sparkles className="size-3" aria-hidden /> From template
          </Button>
          <Button size="sm" onClick={() => void create()} disabled={busy === "new"}>
            {busy === "new" ? (
              <Loader2 className="size-3 animate-spin" aria-hidden />
            ) : (
              <Plus className="size-3" aria-hidden />
            )}
            New {kind === "video" ? "video" : "graphic"}
          </Button>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="overflow-hidden rounded-xl border border-dashed border-border bg-card/40">
          <div className="px-6 py-10 text-center">
            {kind === "video" ? (
              <Film className="mx-auto size-5 text-muted-foreground" aria-hidden />
            ) : (
              <ImageIcon className="mx-auto size-5 text-muted-foreground" aria-hidden />
            )}
            <p className="mt-3 text-[13.5px] font-medium">No projects yet</p>
            <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-muted-foreground">
              {kind === "video"
                ? "Start a timeline, add footage from your library, and render a real MP4 — no screen recording, no mock progress."
                : "Start a canvas, add type and images at the exact platform size, then export a real PNG."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => void create()} disabled={busy === "new"}>
                <Plus className="size-3" aria-hidden /> Create the first one
              </Button>
              <Link
                href="/dashboard/ad-creator"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                <Sparkles className="size-3" aria-hidden /> Start from an ad concept
              </Link>
            </div>
          </div>

        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => {
            const meta = details(project);
            const href = `${studioHref}/${project.id}`;
            return (
              <li
                key={project.id}
                className="group relative overflow-hidden rounded-xl border border-border bg-card transition-colors focus-within:border-foreground/25 hover:border-foreground/25"
              >
                <Link href={href} className="block outline-none">
                  <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-muted/40">
                    {project.previewUrl && project.previewKind === "video" ? (
                      <ProjectVideoPreview url={project.previewUrl} />
                    ) : project.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={project.previewUrl}
                        alt=""
                        loading="lazy"
                        className="size-full object-contain p-2 transition-transform duration-200 motion-reduce:transition-none group-hover:scale-[1.015]"
                      />
                    ) : (
                      <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
                        {project.kind === "video" ? (
                          <Film className="size-5" aria-hidden />
                        ) : (
                          <ImageIcon className="size-5" aria-hidden />
                        )}
                        <span className="text-[10px] uppercase tracking-[0.12em]">No render yet</span>
                      </div>
                    )}

                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-border bg-background/90 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.1em] text-muted-foreground backdrop-blur">
                      {project.source === "ad-creator" ? (
                        <>
                          <Sparkles className="size-2" aria-hidden /> Ad
                        </>
                      ) : project.kind === "video" ? (
                        "Video"
                      ) : (
                        "Graphic"
                      )}
                    </span>

                    {meta.warnings > 0 && (
                      <span
                        className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full border border-border bg-background/90 px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground backdrop-blur"
                        title={`${meta.warnings} design ${meta.warnings === 1 ? "warning" : "warnings"}`}
                      >
                        <AlertTriangle className="size-2.5" aria-hidden />
                        {meta.warnings}
                      </span>
                    )}

                    {meta.duration !== null && (
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-foreground/85 px-1.5 py-0.5 text-[9.5px] font-medium text-background numeral backdrop-blur">
                        <Play className="size-2 fill-current" aria-hidden />
                        {meta.duration.toFixed(1)}s
                      </span>
                    )}
                  </div>

                  <div className="px-3 pb-2 pt-2.5">
                    <p className="truncate text-[13px] font-medium leading-snug">{project.name}</p>
                    <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground numeral">
                      {meta.size} · {meta.extra}
                    </p>
                  </div>
                </Link>

                <div className="flex items-center justify-between gap-2 border-t border-border px-2.5 py-1.5">
                  <span className="truncate text-[10px] text-muted-foreground numeral">
                    {edited(project.updatedAt)}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <Link
                      href={href}
                      className="mr-1 hidden items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
                    >
                      Open <ArrowUpRight className="size-2.5" aria-hidden />
                    </Link>
                    <button
                      type="button"
                      onClick={() => void duplicate(project.id)}
                      disabled={busy === project.id}
                      aria-label={`Duplicate ${project.name}`}
                      className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                    >
                      {busy === project.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(project.id, project.name)}
                      disabled={busy === project.id}
                      aria-label={`Delete ${project.name}`}
                      className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-[var(--danger-ink)] disabled:opacity-40"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Start from a saved template</DialogTitle>
          </DialogHeader>
          {quickPicks.length === 0 ? (
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Nothing saved or used yet. Open a {kind === "video" ? "video" : "graphic"} project, tap
              the star on a template in the gallery, and it will appear here.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {quickPicks.map((template) => {
                const built = template.build({ canvas: defaultCanvas, businessName: "" });
                const isVideoTemplate = "previewTime" in template;
                return (
                  <li key={template.id}>
                    <button
                      type="button"
                      onClick={() => void createFromTemplate(template.id)}
                      disabled={busy === `template:${template.id}`}
                      className="w-full overflow-hidden rounded-lg border border-border text-left transition-colors hover:border-foreground/25 disabled:opacity-60"
                    >
                      <TemplatePreview
                        canvas={built.canvas}
                        elements={built.kind === "image" ? built.elements : built.clips}
                        time={isVideoTemplate ? template.previewTime : undefined}
                        label={`${template.name} preview`}
                        className="aspect-[4/3] border-b border-border"
                      />
                      <span className="block px-2 py-1.5 text-[11px] font-medium">
                        {template.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
