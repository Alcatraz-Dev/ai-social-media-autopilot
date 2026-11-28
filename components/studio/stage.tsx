"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { computeMotion, motionToCss } from "@/lib/studio/motion";
import type { StudioCanvas, StudioElement } from "@/lib/studio/types";

const FONT_STACK: Record<string, string> = {
  sans: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
  display: "var(--font-display), Georgia, serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

type Corner = "nw" | "ne" | "sw" | "se";

export interface StudioStageProps {
  canvas: StudioCanvas;
  elements: StudioElement[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<StudioElement>) => void;
  onInteractionStart: () => void;
  interactive?: boolean;
  /** Playhead time, used for entrance animations. */
  time?: number;
  durations?: Record<string, number>;
  /** Base layers (video frames) rendered under the overlays. */
  children?: React.ReactNode;
  className?: string;
  emptyHint?: string;
}

export function StudioStage({
  canvas,
  elements,
  selectedId,
  onSelect,
  onChange,
  onInteractionStart,
  interactive = true,
  time,
  durations,
  children,
  className,
  emptyHint,
}: StudioStageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const drag = useRef<{
    id: string;
    mode: "move" | Corner;
    startX: number;
    startY: number;
    origin: StudioElement;
  } | null>(null);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      setWidth(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(node);
    setWidth(node.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);

  const scale = width > 0 ? width / canvas.width : 0;

  const handlePointerDown = useCallback(
    (event: React.PointerEvent, element: StudioElement, mode: "move" | Corner) => {
      if (!interactive || element.locked) return;
      event.stopPropagation();
      event.preventDefault();
      (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
      onSelect(element.id);
      onInteractionStart();
      drag.current = {
        id: element.id,
        mode,
        startX: event.clientX,
        startY: event.clientY,
        origin: element,
      };
    },
    [interactive, onInteractionStart, onSelect],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      const current = drag.current;
      if (!current || scale === 0) return;
      const dx = (event.clientX - current.startX) / scale;
      const dy = (event.clientY - current.startY) / scale;
      const origin = current.origin;

      if (current.mode === "move") {
        onChange(current.id, {
          x: Math.round(origin.x + dx),
          y: Math.round(origin.y + dy),
        });
        return;
      }

      const minSize = 24;
      let x = origin.x;
      let y = origin.y;
      let w = origin.width;
      let h = origin.height;
      if (current.mode === "se") {
        w = Math.max(minSize, origin.width + dx);
        h = Math.max(minSize, origin.height + dy);
      }
      if (current.mode === "sw") {
        w = Math.max(minSize, origin.width - dx);
        h = Math.max(minSize, origin.height + dy);
        x = origin.x + (origin.width - w);
      }
      if (current.mode === "ne") {
        w = Math.max(minSize, origin.width + dx);
        h = Math.max(minSize, origin.height - dy);
        y = origin.y + (origin.height - h);
      }
      if (current.mode === "nw") {
        w = Math.max(minSize, origin.width - dx);
        h = Math.max(minSize, origin.height - dy);
        x = origin.x + (origin.width - w);
        y = origin.y + (origin.height - h);
      }
      onChange(current.id, {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(w),
        height: Math.round(h),
      });
    },
    [onChange, scale],
  );

  const endDrag = useCallback(() => {
    drag.current = null;
  }, []);

  const visible = elements.filter((element) => !element.hidden);

  return (
    <div className={cn("flex min-h-0 flex-1 items-center justify-center p-3", className)}>
      <div
        className="relative w-full max-w-full"
        style={{ maxWidth: `min(100%, ${(canvas.width / canvas.height) * 62}vh)` }}
      >
        <div
          ref={frameRef}
          className="relative w-full overflow-hidden bg-white shadow-[0_24px_80px_-40px_oklch(0_0_0/60%)] ring-1 ring-foreground/10"
          style={{
            aspectRatio: `${canvas.width} / ${canvas.height}`,
            backgroundColor: canvas.background,
            touchAction: "none",
          }}
          onPointerDown={() => onSelect(null)}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          role="application"
          aria-label="Composition canvas"
        >
          {children}

          {visible.map((element) => {
            const clipStart = (element as StudioElement & { start?: number }).start ?? 0;
            const active =
              time === undefined ||
              durations?.[element.id] === undefined ||
              (time >= clipStart && time <= clipStart + (durations[element.id] ?? 0));
            if (!active) return null;

            const local = time === undefined ? 99 : time - clipStart;
            const duration = durations?.[element.id] ?? element.width;
            const motionState =
              time === undefined
                ? null
                : computeMotion(element.motion, local, duration, element.text?.content.length ?? 0);

            const isSelected = selectedId === element.id;
            const content = element.text?.content ?? "";
            const chars = motionState?.visibleChars;

            return (
              <div
                key={element.id}
                role={interactive ? "button" : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={element.name || `${element.kind} element`}
                onPointerDown={(event) => handlePointerDown(event, element, "move")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(element.id);
                  }
                }}
                className={cn(
                  "absolute select-none",
                  interactive && "cursor-grab active:cursor-grabbing",
                  isSelected && interactive && "outline outline-1 outline-offset-2 outline-[var(--accent-ink)]",
                )}
                style={{
                  left: element.x * scale,
                  top: element.y * scale,
                  width: element.width * scale,
                  height: element.height * scale,
                  transform: `rotate(${element.rotation}deg)`,
                  opacity: element.opacity,
                  touchAction: "none",
                  ...(motionState ? motionToCss(motionState) : {}),
                }}
              >
                {element.kind === "text" && element.text && (
                  <div
                    className="flex size-full"
                    style={{
                      alignItems: "center",
                      justifyContent:
                        element.text.align === "center"
                          ? "center"
                          : element.text.align === "right"
                            ? "flex-end"
                            : "flex-start",
                      background: element.text.background ?? "transparent",
                      padding: element.text.padding * scale,
                      borderRadius: 14,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: FONT_STACK[element.text.fontFamily],
                        fontSize: element.text.fontSize * scale,
                        fontWeight: element.text.fontWeight,
                        color: element.text.color,
                        textAlign: element.text.align,
                        letterSpacing: element.text.letterSpacing * scale,
                        lineHeight: element.text.lineHeight,
                        textTransform: element.text.uppercase ? "uppercase" : "none",
                        fontStyle: element.text.italic ? "italic" : "normal",
                        whiteSpace: "pre-wrap",
                        width: "100%",
                        wordBreak: "break-word",
                      }}
                    >
                      {chars == null ? content : content.slice(0, chars)}
                      {chars != null && chars < content.length ? (
                        <span className="opacity-30">|</span>
                      ) : null}
                    </span>
                  </div>
                )}

                {element.kind === "image" && element.src && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={element.src}
                    alt=""
                    draggable={false}
                    className="size-full"
                    style={{
                      objectFit: element.fit,
                      borderRadius: element.radius * scale,
                    }}
                  />
                )}

                {element.kind === "image" && !element.src && (
                  <div className="flex size-full items-center justify-center bg-muted text-[11px] text-muted-foreground">
                    Image
                  </div>
                )}

                {element.kind === "shape" && element.shape && (
                  <div
                    className="size-full"
                    style={{
                      background:
                        element.shape.type === "ellipse" ? "transparent" : element.shape.fill,
                      borderRadius:
                        element.shape.type === "ellipse" ? "9999px" : element.radius * scale,
                      border: element.shape.stroke
                        ? `${Math.max(1, element.shape.strokeWidth * scale)}px solid ${element.shape.stroke}`
                        : undefined,
                    }}
                  />
                )}

                {isSelected && interactive && (
                  <>
                    {(["nw", "ne", "sw", "se"] as Corner[]).map((corner) => (
                      <span
                        key={corner}
                        aria-hidden
                        onPointerDown={(event) => handlePointerDown(event, element, corner)}
                        className={cn(
                          "absolute size-2.5 rounded-[2px] border border-[var(--accent-ink)] bg-white",
                          corner === "nw" && "-left-1.5 -top-1.5 cursor-nwse-resize",
                          corner === "ne" && "-right-1.5 -top-1.5 cursor-nesw-resize",
                          corner === "sw" && "-bottom-1.5 -left-1.5 cursor-nesw-resize",
                          corner === "se" && "-bottom-1.5 -right-1.5 cursor-nwse-resize",
                        )}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}

          {visible.length === 0 && emptyHint && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <p className="max-w-[220px] text-center text-[11.5px] leading-relaxed text-muted-foreground">
                {emptyHint}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
