"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Images,
  Loader2,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
  Undo2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { useStudioHistory } from "@/hooks/use-studio-history";
import { applyEditPlan } from "@/lib/studio/compose";
import type { EditPlan } from "@/lib/studio/ai";
import {
  createTextElement,
  documentDuration,
  elementToClip,
  newId,
  type StudioVideoClip,
  type StudioVideoDocument,
  type StudioElement,
  type StudioVideoTrack,
} from "@/lib/studio/types";
import { AiAssistant } from "@/components/studio/ai-assistant";
import { ExportDialog } from "@/components/studio/export-dialog";
import { Inspector } from "@/components/studio/inspector";
import { MediaPanel, type StudioMediaAsset } from "@/components/studio/media-panel";
import { StudioStage } from "@/components/studio/stage";
import { Timeline } from "@/components/studio/timeline";
import { saveStudioProject } from "@/app/dashboard/actions/studio";

function ToolButton({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </button>
  );
}

function makeTextElement(canvas: { width: number; height: number }): StudioElement {
  const base = createTextElement();
  return {
    ...base,
    x: Math.round(canvas.width * 0.08),
    y: Math.round(canvas.height * 0.4),
    width: Math.round(canvas.width * 0.84),
    height: Math.round(canvas.height * 0.24),
    text: {
      ...base.text!,
      fontSize: Math.round(canvas.width * 0.085),
      letterSpacing: -Math.round(canvas.width * 0.001),
    },
  };
}

function makeShapeElement(canvas: { width: number; height: number }): StudioElement {
  return {
    id: newId("sh"),
    kind: "shape",
    x: Math.round(canvas.width * 0.1),
    y: Math.round(canvas.height * 0.62),
    width: Math.round(canvas.width * 0.3),
    height: Math.round(canvas.height * 0.04),
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    fit: "cover",
    radius: 999,
    motion: "wipe",
    shape: { type: "rect", fill: "#5b52c9", stroke: null, strokeWidth: 0 },
  };
}

function BaseLayer({
  doc,
  time,
  playing,
}: {
  doc: StudioVideoDocument;
  time: number;
  playing: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const baseTrackIds = doc.tracks.filter((track) => track.kind === "video").map((track) => track.id);
  const active = doc.clips
    .filter(
      (clip) =>
        baseTrackIds.includes(clip.trackId) &&
        (clip.type === "video" || clip.type === "image") &&
        time >= clip.start &&
        time < clip.start + clip.duration,
    )
    .sort((a, b) => b.start - a.start)[0];

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !active || active.type !== "video") return;
    const target = active.trimStart + (time - active.start);
    if (Math.abs(video.currentTime - target) > 0.35) {
      try {
        video.currentTime = Math.max(0, target);
      } catch {
        // Seeking before metadata loads is a no-op; the next frame retries.
      }
    }
    if (playing) void video.play().catch(() => undefined);
    else video.pause();
  }, [active?.id, active, playing, time]);

  if (!active) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[#0f0f12]">
        <p className="max-w-[240px] px-6 text-center text-[11px] leading-relaxed text-white/45">
          Drop in a video, image or title to start the timeline.
        </p>
      </div>
    );
  }

  if (active.type === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={active.src ?? ""}
        alt=""
        className="absolute inset-0 size-full"
        style={{ objectFit: active.fit }}
        draggable={false}
      />
    );
  }

  const track = doc.tracks.find((entry) => entry.id === active.trackId);
  return (
    <video
      ref={videoRef}
      key={active.id}
      src={active.src ?? ""}
      muted={!doc.originalAudio || Boolean(track?.muted)}
      playsInline
      className="absolute inset-0 size-full"
      style={{ objectFit: active.fit }}
      aria-label="Video preview"
    />
  );
}

export function VideoEditor({
  project,
  media,
  aiConfigured,
}: {
  project: { id: string; name: string; document: StudioVideoDocument };
  media: StudioMediaAsset[];
  aiConfigured: boolean;
}) {
  const history = useStudioHistory<StudioVideoDocument>(project.document);
  const doc = history.present;
  const duration = documentDuration(doc);

  const [name, setName] = useState(project.name);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(64);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [assets, setAssets] = useState(media);
  const [drawer, setDrawer] = useState<"media" | "ai" | "inspect" | null>(null);
  const [rightTab, setRightTab] = useState<"properties" | "ai">("properties");

  const firstRun = useRef(true);
  const lastSaved = useRef({ json: JSON.stringify(project.document), name: project.name });

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    // Never autosave an untouched document (also keeps StrictMode's double
    // mount from firing a pointless write).
    const json = JSON.stringify(doc);
    if (json === lastSaved.current.json && name === lastSaved.current.name) return;

    const timer = setTimeout(async () => {
      setSaving(true);
      const result = await saveStudioProject(project.id, doc, name);
      setSaving(false);
      if (result.ok) {
        lastSaved.current = { json, name };
        setSavedAt(
          new Date(result.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        );
      } else {
        toast.error(result.error);
      }
    }, 1100);
    return () => clearTimeout(timer);
  }, [doc, name, project.id]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      setTime((current) => {
        const next = current + delta;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  const overlayTrackIds = doc.tracks.filter((track) => track.kind !== "video").map((track) => track.id);
  const overlayClips = doc.clips.filter(
    (clip) => overlayTrackIds.includes(clip.trackId) && clip.type !== "audio",
  );
  const durations = Object.fromEntries(overlayClips.map((clip) => [clip.id, clip.duration]));
  const selected = doc.clips.find((clip) => clip.id === selectedId) ?? null;

  const replaceClip = useCallback(
    (id: string, patch: Partial<StudioVideoClip>) => {
      history.replace((current) => ({
        ...current,
        clips: current.clips.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)),
      }));
    },
    [history],
  );

  const commitClip = useCallback(
    (id: string, patch: Partial<StudioVideoClip>) => {
      history.commit((current) => ({
        ...current,
        clips: current.clips.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)),
      }));
    },
    [history],
  );

  const addAsset = (asset: StudioMediaAsset) => {
    const clipStart = Math.min(time, Math.max(0, duration - 1));
    const baseTrack = doc.tracks.find((track) => track.kind === "video");
    const overlayTrack = doc.tracks.find((track) => track.kind === "overlay");
    const isVideo = asset.kind === "video";
    const trackId = isVideo ? baseTrack?.id : overlayTrack?.id;
    if (!trackId) {
      toast.error("Add an overlay track first.");
      return;
    }
    const clipDuration = isVideo ? Math.max(2, Math.min(asset.durationSeconds ?? 8, 30)) : 4;

    const element: StudioElement = {
      id: newId("cl"),
      kind: "image",
      name: asset.filename,
      x: isVideo ? 0 : Math.round(doc.canvas.width * 0.12),
      y: isVideo ? 0 : Math.round(doc.canvas.height * 0.12),
      width: isVideo ? doc.canvas.width : Math.round(doc.canvas.width * 0.55),
      height: isVideo ? doc.canvas.height : Math.round(doc.canvas.width * 0.55),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      mediaId: asset.id,
      src: asset.url,
      filename: asset.filename,
      fit: "cover",
      radius: isVideo ? 0 : 18,
      motion: isVideo ? "none" : "pop",
    };

    const clip: StudioVideoClip = {
      ...elementToClip(element, trackId, isVideo ? clipStart : clipStart, clipDuration),
      type: isVideo ? "video" : "image",
    };

    history.commit((current) => ({
      ...current,
      duration: Math.max(current.duration, clip.start + clipDuration),
      clips: [...current.clips, clip],
    }));
    setSelectedId(clip.id);
    if (!isVideo) setTime(clipStart);
  };

  const addText = () => {
    const overlayTrack = doc.tracks.find((track) => track.kind === "overlay");
    if (!overlayTrack) return toast.error("Add an overlay track first.");
    const element = makeTextElement(doc.canvas);
    const start = Math.min(time, Math.max(0, duration - 1));
    const clip: StudioVideoClip = { ...elementToClip(element, overlayTrack.id, start, 3) };
    history.commit((current) => ({ ...current, clips: [...current.clips, clip] }));
    setSelectedId(clip.id);
  };

  const addShape = () => {
    const overlayTrack = doc.tracks.find((track) => track.kind === "overlay");
    if (!overlayTrack) return toast.error("Add an overlay track first.");
    const element = makeShapeElement(doc.canvas);
    const start = Math.min(time, Math.max(0, duration - 1));
    const clip: StudioVideoClip = { ...elementToClip(element, overlayTrack.id, start, 2.5) };
    history.commit((current) => ({ ...current, clips: [...current.clips, clip] }));
    setSelectedId(clip.id);
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    history.commit((current) => ({
      ...current,
      clips: current.clips.filter((clip) => clip.id !== selectedId),
    }));
    setSelectedId(null);
  }, [history, selectedId]);

  const duplicateSelected = useCallback(() => {
    if (!selected) return;
    const clone: StudioVideoClip = {
      ...selected,
      id: newId("cl"),
      start: Math.min(duration - 0.2, selected.start + selected.duration),
    };
    history.commit((current) => ({ ...current, clips: [...current.clips, clone] }));
    setSelectedId(clone.id);
  }, [duration, history, selected]);

  const splitSelected = useCallback(() => {
    if (!selected) return;
    const offset = time - selected.start;
    if (offset < 0.15 || offset > selected.duration - 0.15) {
      toast.error("Move the playhead inside the clip to split it.");
      return;
    }
    const first: StudioVideoClip = { ...selected, duration: Number(offset.toFixed(2)) };
    const second: StudioVideoClip = {
      ...selected,
      id: newId("cl"),
      start: Number(time.toFixed(2)),
      duration: Number((selected.duration - offset).toFixed(2)),
      trimStart:
        selected.type === "video"
          ? Number((selected.trimStart + offset).toFixed(2))
          : selected.trimStart,
    };
    history.commit((current) => ({
      ...current,
      clips: current.clips.flatMap((clip) => (clip.id === selected.id ? [first, second] : [clip])),
    }));
    setSelectedId(second.id);
    toast.success("Clip split at the playhead");
  }, [history, selected, time]);

  const toggleTrack = (id: string, patch: Partial<StudioVideoTrack>) => {
    history.commit((current) => ({
      ...current,
      tracks: current.tracks.map((track) => (track.id === id ? { ...track, ...patch } : track)),
    }));
  };

  const addTrack = () => {
    const overlayCount = doc.tracks.filter((track) => track.kind === "overlay").length;
    if (overlayCount >= 4) {
      toast.error("Four overlay tracks is the limit.");
      return;
    }
    history.commit((current) => ({
      ...current,
      tracks: [
        ...current.tracks,
        {
          id: newId("tr"),
          name: `Overlay ${overlayCount + 1}`,
          kind: "overlay",
          muted: false,
          hidden: false,
        },
      ],
    }));
  };

  const applyPlan = (plan: EditPlan) => {
    history.commit((current) => applyEditPlan(current, plan) as StudioVideoDocument);
  };

  // Keyboard shortcuts read the latest actions through a ref so the listener is
  // not re-bound on every playhead tick.
  const actionsRef = useRef<{
    addText: () => void;
    splitSelected: () => void;
    deleteSelected: () => void;
    duplicateSelected: () => void;
  } | null>(null);

  useEffect(() => {
    actionsRef.current = { addText, splitSelected, deleteSelected, duplicateSelected };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches("input, textarea, select, [contenteditable='true']")) return;
      const meta = event.metaKey || event.ctrlKey;
      const actions = actionsRef.current;

      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) history.redo();
        else history.undo();
        return;
      }
      if (meta && event.key.toLowerCase() === "d") {
        event.preventDefault();
        actions?.duplicateSelected();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        actions?.deleteSelected();
        return;
      }
      if (event.key === " ") {
        event.preventDefault();
        setPlaying((value) => !value);
        return;
      }
      if (event.key.toLowerCase() === "s" && !meta) {
        event.preventDefault();
        actions?.splitSelected();
        return;
      }
      if (event.key.toLowerCase() === "t" && !meta) {
        event.preventDefault();
        actions?.addText();
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const step = event.shiftKey ? 1 : 1 / 30;
        setTime((current) =>
          Math.max(
            0,
            Math.min(duration, current + (event.key === "ArrowRight" ? step : -step)),
          ),
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [duration, history]);

  const panelMedia = (
    <MediaPanel
      assets={assets}
      onUploaded={(asset) => setAssets((current) => [asset, ...current])}
      onInsert={(asset) => {
        addAsset(asset);
        setDrawer(null);
      }}
      insertLabel="Insert into timeline"
    />
  );

  const panelInspector = (
    <Inspector
      element={selected}
      allowTrim={selected?.type === "video"}
      timing={
        selected
          ? { start: selected.start, duration: selected.duration, trimStart: selected.trimStart }
          : null
      }
      onChange={(patch) => selected && commitClip(selected.id, patch)}
      onTimingChange={(patch) => selected && commitClip(selected.id, patch)}
    />
  );

  const panelAi = (
    <AiAssistant
      duration={duration}
      hasVideo={doc.clips.some((clip) => clip.type === "video")}
      platform="instagram"
      aiConfigured={aiConfigured}
      onApply={applyPlan}
    />
  );

  return (
    <div className="flex w-full min-w-0 flex-col overflow-x-hidden lg:h-[calc(100dvh-108px)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
        <Link
          href="/dashboard/video-studio"
          aria-label="Back to video studio"
          className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Project name"
            className="w-full max-w-[420px] truncate rounded border border-transparent px-1 text-[15px] font-medium tracking-[-0.01em] outline-none transition-colors hover:border-border focus-visible:border-ring"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[10.5px] text-muted-foreground">
            <span className="numeral">
              {doc.canvas.width}×{doc.canvas.height}
            </span>
            <span aria-hidden>·</span>
            <span className="numeral">{duration.toFixed(1)}s</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1 numeral">
              {saving ? (
                <>
                  <Loader2 className="size-2.5 animate-spin" aria-hidden /> Saving…
                </>
              ) : savedAt ? (
                <>
                  <Check className="size-2.5 text-[var(--success-ink)]" aria-hidden /> Saved {savedAt}
                </>
              ) : (
                "Autosave on"
              )}
            </span>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={history.undo}
            disabled={!history.canUndo}
            aria-label="Undo"
            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
          >
            <Undo2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={history.redo}
            disabled={!history.canRedo}
            aria-label="Redo"
            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
          >
            <Redo2 className="size-4" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
          <Button size="sm" onClick={() => setExporting(true)}>
            <Upload className="size-3" aria-hidden /> Export
          </Button>
        </div>

        <div className="flex basis-full items-center gap-0.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ToolButton icon={Type} label="Text" onClick={addText} />
          <ToolButton icon={Square} label="Shape" onClick={addShape} />
          <span className="mx-1 h-3.5 w-px shrink-0 bg-border" aria-hidden />
          <ToolButton icon={Scissors} label="Split" onClick={splitSelected} disabled={!selected} />
          <ToolButton icon={Copy} label="Duplicate" onClick={duplicateSelected} disabled={!selected} />
          <ToolButton icon={Plus} label="Track" onClick={addTrack} />
          <span className="ml-auto hidden shrink-0 items-center gap-1.5 pr-1 text-[10px] text-muted-foreground lg:flex">
            <kbd className="rounded border border-border px-1 font-sans">space</kbd> play
            <kbd className="rounded border border-border px-1 font-sans">⌫</kbd> delete
            <kbd className="rounded border border-border px-1 font-sans">⌘Z</kbd> undo
          </span>
        </div>
      </div>

      <div className="flex items-center gap-0.5 border-b border-border py-1.5 xl:hidden">
        {(
          [
            ["media", "Media", Images],
            ["inspect", "Properties", SlidersHorizontal],
            ["ai", "AI edit", Sparkles],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setDrawer(drawer === id ? null : id)}
            aria-pressed={drawer === id}
            className={cn(
              "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md border text-[10.5px] transition-colors",
              drawer === id
                ? "border-foreground/20 bg-muted font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:bg-muted/60",
            )}
          >
            <Icon className="size-3" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="hidden w-[220px] shrink-0 border-r border-border lg:flex lg:flex-col">
          {panelMedia}
        </aside>

        <main className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-muted/20">
          <div className="hidden flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:flex">
            <p className="label-caps">Preview</p>
            <p className="text-[10px] text-muted-foreground">
              Simulated playback · export is frame-accurate
            </p>
          </div>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 pb-2 sm:px-5"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, var(--border) 1px, transparent 0)",
              backgroundSize: "22px 22px",
            }}
          >
            <StudioStage
              canvas={doc.canvas}
              elements={overlayClips as unknown as StudioElement[]}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChange={replaceClip}
              onInteractionStart={history.snapshot}
              time={time}
              durations={durations}
              className="min-h-[140px] p-0"
            >
              <BaseLayer doc={doc} time={time} playing={playing} />
            </StudioStage>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-3 py-1.5">
            <button
              type="button"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? "Pause" : "Play"}
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-transform active:scale-95"
            >
              {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            </button>
            <span className="whitespace-nowrap text-[11px] text-muted-foreground numeral">
              {time.toFixed(2)}
              <span className="opacity-50"> / {duration.toFixed(2)}s</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.02}
              value={time}
              onChange={(event) => {
                setTime(Number(event.target.value));
                setPlaying(false);
              }}
              aria-label="Scrub timeline"
              className="mx-1 h-1 min-w-0 flex-1 accent-[var(--accent-ink)]"
            />
          </div>
        </main>

        <aside className="hidden w-[286px] shrink-0 flex-col border-l border-border xl:flex">
          <div className="flex border-b border-border">
            {(
              [
                ["properties", "Properties", SlidersHorizontal],
                ["ai", "AI edit", Sparkles],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRightTab(id)}
                aria-pressed={rightTab === id}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2 text-[10.5px] transition-colors",
                  rightTab === id
                    ? "border-foreground font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3" aria-hidden />
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {rightTab === "properties" ? panelInspector : panelAi}
          </div>
        </aside>

        {drawer && (
          <div
            className="fixed inset-0 z-50 flex justify-end xl:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={drawer === "media" ? "Media" : drawer === "ai" ? "AI edit" : "Properties"}
          >
            <button
              type="button"
              aria-label="Close panel"
              onClick={() => setDrawer(null)}
              className="absolute inset-0 bg-foreground/40 backdrop-blur-[1px]"
            />
            <div className="relative flex h-full w-[90%] max-w-[380px] flex-col border-l border-border bg-card shadow-2xl">
              <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
                <span className="text-[12px] font-medium">
                  {drawer === "media" ? "Media" : drawer === "ai" ? "AI edit" : "Properties"}
                </span>
                <button
                  type="button"
                  onClick={() => setDrawer(null)}
                  aria-label="Close panel"
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {drawer === "media" ? panelMedia : drawer === "ai" ? panelAi : panelInspector}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="h-[196px] min-w-0 shrink-0 overflow-hidden border-t border-border sm:h-[228px]">
        <Timeline
          tracks={doc.tracks}
          clips={doc.clips}
          duration={duration}
          time={time}
          selectedId={selectedId}
          zoom={zoom}
          onZoom={setZoom}
          onSeek={(value) => {
            setTime(value);
            setPlaying(false);
          }}
          onSelect={setSelectedId}
          onChangeClip={replaceClip}
          onInteractionStart={history.snapshot}
          onToggleTrack={toggleTrack}
          onAddTrack={addTrack}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border py-1.5 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Wand2 className="size-2.5" aria-hidden /> AI proposes only edits the renderer supports.
        </span>
        <span className="hidden items-center gap-1 sm:inline-flex">
          <Plus className="size-2.5" aria-hidden /> Click a media asset to place it at the playhead.
        </span>
      </div>

      {exporting && (
        <ExportDialog document={doc} projectId={project.id} onClose={() => setExporting(false)} />
      )}
    </div>
  );
}
