"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import {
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
  createStudioProject,
  deleteStudioProject,
  duplicateStudioProject,
} from "@/app/dashboard/actions/studio";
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
  thumbnailUrl: string | null;
}

function details(project: StudioProjectRow) {
  const document = project.document as unknown as StudioDocument;
  if (!document || !document.kind) {
    return { size: "—", extra: "Empty composition", duration: null as number | null, layers: 0 };
  }
  if (document.kind === "image") {
    return {
      size: `${document.canvas.width}×${document.canvas.height}`,
      extra: `${document.elements.length} layer${document.elements.length === 1 ? "" : "s"}`,
      duration: null,
      layers: document.elements.length,
    };
  }
  return {
    size: `${document.canvas.width}×${document.canvas.height}`,
    extra: `${document.clips.length} clip${document.clips.length === 1 ? "" : "s"}`,
    duration: document.duration,
    layers: document.clips.length,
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
        <Button size="sm" onClick={() => void create()} disabled={busy === "new"}>
          {busy === "new" ? (
            <Loader2 className="size-3 animate-spin" aria-hidden />
          ) : (
            <Plus className="size-3" aria-hidden />
          )}
          New {kind === "video" ? "video" : "graphic"}
        </Button>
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
                    {project.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={project.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        className={cn(
                          "size-full transition-transform duration-200 motion-reduce:transition-none group-hover:scale-[1.015]",
                          project.kind === "video" ? "object-cover" : "object-contain p-2",
                        )}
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
    </section>
  );
}
