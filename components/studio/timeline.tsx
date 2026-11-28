"use client";

import { useCallback, useRef } from "react";
import { Eye, EyeOff, Lock, Plus, Volume2, VolumeX } from "lucide-react";
import { cn } from "cn";
import type { StudioVideoClip, StudioVideoTrack } from "@/lib/studio/types";

export interface TimelineProps {
  tracks: StudioVideoTrack[];
  clips: StudioVideoClip[];
  duration: number;
  time: number;
  selectedId: string | null;
  zoom: number;
  onZoom: (value: number) => void;
  onSeek: (seconds: number) => void;
  onSelect: (id: string | null) => void;
  onChangeClip: (id: string, patch: Partial<StudioVideoClip>) => void;
  onInteractionStart: () => void;
  onToggleTrack: (id: string, patch: Partial<StudioVideoTrack>) => void;
  onAddTrack: () => void;
}

function clipLabel(clip: StudioVideoClip) {
  if (clip.type === "text") return clip.text?.content?.slice(0, 28) || "Text";
  if (clip.type === "audio") return clip.filename || "Audio";
  if (clip.filename) return clip.filename;
  return clip.type === "image" ? "Image" : "Clip";
}

export function Timeline({
  tracks,
  clips,
  duration,
  time,
  selectedId,
  zoom,
  onZoom,
  onSeek,
  onSelect,
  onChangeClip,
  onInteractionStart,
  onToggleTrack,
  onAddTrack,
}: TimelineProps) {
  const laneRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: string;
    mode: "move" | "trim-start" | "trim-end";
    startX: number;
    origin: StudioVideoClip;
  } | null>(null);

  const px = zoom;
  const totalWidth = Math.max(duration * px + 80, 640);
  const step = duration > 90 ? 10 : duration > 30 ? 5 : 1;

  const timeFromEvent = useCallback(
    (clientX: number) => {
      const node = laneRef.current;
      if (!node) return 0;
      const rect = node.getBoundingClientRect();
      const seconds = (clientX - rect.left + node.scrollLeft) / px;
      return Math.max(0, Math.min(duration, seconds));
    },
    [duration, px],
  );

  const onClipPointerDown = (
    event: React.PointerEvent,
    clip: StudioVideoClip,
    mode: "move" | "trim-start" | "trim-end",
  ) => {
    event.stopPropagation();
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    onSelect(clip.id);
    onInteractionStart();
    drag.current = { id: clip.id, mode, startX: event.clientX, origin: clip };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const current = drag.current;
    if (!current) return;
    const delta = (event.clientX - current.startX) / px;
    const origin = current.origin;

    if (current.mode === "move") {
      const start = Math.max(0, Math.min(duration - 0.2, origin.start + delta));
      onChangeClip(current.id, { start: Math.round(start * 100) / 100 });
      return;
    }
    if (current.mode === "trim-start") {
      const maxDelta = origin.duration - 0.2;
      const applied = Math.max(-origin.trimStart, Math.min(maxDelta, delta));
      onChangeClip(current.id, {
        start: Math.round((origin.start + applied) * 100) / 100,
        duration: Math.round((origin.duration - applied) * 100) / 100,
        trimStart: Math.round((origin.trimStart + applied) * 100) / 100,
      });
      return;
    }
    const durationNext = Math.max(0.2, Math.min(duration - origin.start, origin.duration + delta));
    onChangeClip(current.id, { duration: Math.round(durationNext * 100) / 100 });
  };

  const endDrag = () => {
    drag.current = null;
  };

  return (
    <div className="flex min-h-0 flex-col border-t border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="label-caps shrink-0">Timeline</span>
          <span className="whitespace-nowrap text-[10px] text-muted-foreground numeral sm:text-[10.5px]">
            {duration.toFixed(1)}s · {clips.length} clip{clips.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAddTrack}
            className="hidden items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-muted hover:text-foreground sm:inline-flex"
          >
            <Plus className="size-3" aria-hidden /> Overlay track
          </button>
          <label className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
            <span className="hidden sm:inline">Zoom</span>
            <input
              type="range"
              min={24}
              max={180}
              step={4}
              value={zoom}
              onChange={(event) => onZoom(Number(event.target.value))}
              className="h-1 w-14 accent-[var(--accent-ink)] sm:w-24"
              aria-label="Timeline zoom"
            />
          </label>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="w-[124px] shrink-0 border-r border-border">
          <div className="h-7 border-b border-border" />
          {tracks.map((track) => (
            <div
              key={track.id}
              className="flex h-11 items-center gap-1 border-b border-border px-2"
            >
              <span className="min-w-0 flex-1 truncate text-[10.5px] font-medium">{track.name}</span>
              <button
                type="button"
                onClick={() => onToggleTrack(track.id, { muted: !track.muted })}
                aria-label={track.muted ? `Unmute ${track.name}` : `Mute ${track.name}`}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {track.muted ? <VolumeX className="size-3" /> : <Volume2 className="size-3" />}
              </button>
              <button
                type="button"
                onClick={() => onToggleTrack(track.id, { hidden: !track.hidden })}
                aria-label={track.hidden ? `Show ${track.name}` : `Hide ${track.name}`}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {track.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
              </button>
            </div>
          ))}
          {tracks.length === 0 && <div className="h-11 border-b border-border" />}
        </div>

        <div
          ref={laneRef}
          className="relative min-h-0 flex-1 overflow-x-auto overflow-y-hidden"
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div
            className="relative"
            style={{ width: totalWidth, height: `${28 + Math.max(1, tracks.length) * 44}px` }}
          >
            <div
              className="sticky top-0 z-10 h-7 cursor-ew-resize border-b border-border bg-card"
              onPointerDown={(event) => {
                endDrag();
                onSelect(null);
                onSeek(timeFromEvent(event.clientX));
              }}
            >
              {Array.from({ length: Math.ceil(duration / step) + 1 }).map((_, index) => {
                const seconds = index * step;
                return (
                  <span
                    key={seconds}
                    className="absolute top-0 h-full border-l border-border/70 pl-1 text-[9.5px] leading-7 text-muted-foreground numeral"
                    style={{ left: seconds * px }}
                  >
                    {seconds % 5 === 0 || duration <= 20 ? `${seconds}s` : ""}
                  </span>
                );
              })}
            </div>

            {tracks.map((track, trackIndex) => (
              <div
                key={track.id}
                className={cn(
                  "absolute inset-x-0 h-11 border-b border-border",
                  trackIndex % 2 === 1 && "bg-muted/30",
                )}
                style={{ top: 28 + trackIndex * 44 }}
              >
                {clips
                  .filter((clip) => clip.trackId === track.id)
                  .map((clip) => {
                    const selected = selectedId === clip.id;
                    return (
                      <div
                        key={clip.id}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(event) => onClipPointerDown(event, clip, "move")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelect(clip.id);
                          }

                        }}
                        aria-label={`${clipLabel(clip)} clip`}
                        className={cn(
                          "group absolute top-1.5 flex h-8 cursor-grab items-center overflow-hidden rounded-[5px] border px-2 text-left",
                          selected
                            ? "border-[var(--accent-ink)] bg-[var(--accent-soft)]"
                            : "border-foreground/15 bg-secondary hover:border-foreground/30",
                          track.hidden && "opacity-40",
                        )}
                        style={{ left: clip.start * px, width: Math.max(18, clip.duration * px) }}
                      >
                        <span className="pointer-events-none truncate text-[10px] font-medium">
                          {clipLabel(clip)}
                        </span>
                        <span
                          role="separator"
                          aria-hidden
                          onPointerDown={(event) => onClipPointerDown(event, clip, "trim-start")}
                          className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize bg-foreground/20 opacity-0 group-hover:opacity-100"
                        />
                        <span
                          role="separator"
                          aria-hidden
                          onPointerDown={(event) => onClipPointerDown(event, clip, "trim-end")}
                          className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-foreground/20 opacity-0 group-hover:opacity-100"
                        />
                      </div>
                    );
                  })}
              </div>
            ))}

            <div
              className="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-[var(--accent-ink)]"
              style={{ left: time * px }}
            >
              <span className="absolute -left-[5px] top-0 size-2.5 rotate-45 rounded-[1px] bg-[var(--accent-ink)]" />
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border px-3 py-1 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Lock className="size-2.5" aria-hidden /> Drag clips to move · edges to trim · ruler to scrub
        </span>
        <span className="numeral">{time.toFixed(2)}s</span>
      </div>
    </div>
  );
}
