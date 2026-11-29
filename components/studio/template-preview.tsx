"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import type { StudioCanvas, StudioElement } from "@/lib/studio/types";

const FONT_STACK: Record<string, string> = {
  sans: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
  display: "var(--font-display), Georgia, serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

type TimedElement = StudioElement & { start?: number; duration?: number };

/**
 * A template is a document, so its thumbnail is the document itself, scaled to
 * fit. That keeps previews honest: what you see is the layout you get, and a
 * new template cannot ship with a mismatched mock image.
 */
export function TemplatePreview({
  canvas,
  elements,
  time,
  className,
  label,
}: {
  canvas: StudioCanvas;
  elements: StudioElement[];
  /** For video templates: the second the still should show. */
  time?: number;
  className?: string;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      setSize({ width: rect?.width ?? 0, height: rect?.height ?? 0 });
    });
    observer.observe(node);
    const rect = node.getBoundingClientRect();
    setSize({ width: rect.width, height: rect.height });
    return () => observer.disconnect();
  }, []);

  const scale =
    size.width > 0 && size.height > 0
      ? Math.min(size.width / canvas.width, size.height / canvas.height)
      : 0;

  const visible = elements.filter((element) => {
    if (element.hidden) return false;
    if (time === undefined) return true;
    const clip = element as TimedElement;
    if (clip.start === undefined) return true;
    return time >= clip.start && time <= clip.start + (clip.duration ?? 0);
  });

  return (
    <div
      ref={ref}
      className={cn("relative flex items-center justify-center overflow-hidden", className)}
      style={{ backgroundColor: canvas.background }}
      role="img"
      aria-label={label ?? "Template preview"}
    >
      {scale > 0 && (
        <div
          className="relative shrink-0"
          style={{ width: canvas.width * scale, height: canvas.height * scale }}
        >
          {visible.map((element) => (
            <div
              key={element.id}
              className="absolute overflow-hidden"
              style={{
                left: element.x * scale,
                top: element.y * scale,
                width: element.width * scale,
                height: element.height * scale,
                transform: `rotate(${element.rotation}deg)`,
                opacity: element.opacity,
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
                    borderRadius: 14 * scale,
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
                    {element.text.content}
                  </span>
                </div>
              )}

              {element.kind === "image" &&
                (element.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={element.src}
                    alt=""
                    className="size-full"
                    style={{
                      objectFit: element.fit,
                      borderRadius: element.radius * scale,
                    }}
                  />
                ) : (
                  <div
                    className="size-full bg-muted"
                    style={{ borderRadius: element.radius * scale }}
                  />
                ))}

              {element.kind === "shape" && element.shape && (
                <div
                  className="size-full"
                  style={{
                    background:
                      element.shape.type === "ellipse" ? "transparent" : element.shape.fill,
                    borderRadius:
                      element.shape.type === "ellipse" ? "9999px" : element.radius * scale,
                    border:
                      element.shape.type === "ellipse"
                        ? `${Math.max(1, element.height * scale)}px solid ${element.shape.fill}`
                        : undefined,
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
