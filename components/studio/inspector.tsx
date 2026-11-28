"use client";

import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { cn } from "cn";
import { MOTION_KEYS, MOTION_LABELS, type StudioElement, type StudioVideoClip } from "@/lib/studio/types";

const SHAPES = ["rect", "ellipse", "line"] as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[10.5px] text-muted-foreground">{label}</span>
      <span className="w-[58%] shrink-0">{children}</span>
    </label>
  );
}

const inputClass =
  "h-7 w-full rounded border border-input bg-transparent px-1.5 text-[11.5px] outline-none focus-visible:border-ring numeral";

export function Inspector({
  element,
  timing,
  allowTrim = false,
  mode = "video",
  onChange,
  onTimingChange,
}: {
  element: (StudioElement & { start?: number; duration?: number; trimStart?: number }) | null;
  timing?: { start: number; duration: number; trimStart: number } | null;
  allowTrim?: boolean;
  mode?: "video" | "image";
  onChange: (patch: Partial<StudioVideoClip>) => void;
  onTimingChange: (patch: { start?: number; duration?: number; trimStart?: number }) => void;
}) {
  if (!element) {
    return (
      <div className="p-3">
        <p className="label-caps">Inspector</p>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          Select an element on the canvas or a clip in the timeline to edit its properties.
        </p>
        <dl className="mt-4 space-y-1.5 border-t border-border pt-3 text-[10.5px] text-muted-foreground">
          <div className="flex justify-between">
            <dt>Select</dt>
            <dd className="numeral">click</dd>
          </div>
          <div className="flex justify-between">
            <dt>Delete</dt>
            <dd className="numeral">⌫</dd>
          </div>
          <div className="flex justify-between">
            <dt>Undo / redo</dt>
            <dd className="numeral">⌘Z / ⇧⌘Z</dd>
          </div>
          {mode === "video" && (
            <>
              <div className="flex justify-between">
                <dt>Split at playhead</dt>
                <dd className="numeral">S</dd>
              </div>
              <div className="flex justify-between">
                <dt>Play / pause</dt>
                <dd className="numeral">Space</dd>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <dt>Add text</dt>
            <dd className="numeral">T</dd>
          </div>
        </dl>
      </div>
    );
  }

  const text = element.text;
  const shape = element.shape;

  return (
    <div className="space-y-4 p-3">
      <div>
        <p className="label-caps">Inspector</p>
        <p className="mt-0.5 text-[10.5px] text-muted-foreground">
          {element.kind} · {element.id.slice(-4)}
        </p>
      </div>

      {timing && (
        <section className="space-y-1.5 border-t border-border pt-3">
          <p className="label-caps">Timing</p>
          <Row label="Start (s)">
            <input
              type="number"
              step={0.1}
              min={0}
              value={Number(timing.start.toFixed(2))}
              onChange={(event) => onTimingChange({ start: Number(event.target.value) })}
              className={inputClass}
            />
          </Row>
          <Row label="Duration (s)">
            <input
              type="number"
              step={0.1}
              min={0.2}
              value={Number(timing.duration.toFixed(2))}
              onChange={(event) => onTimingChange({ duration: Number(event.target.value) })}
              className={inputClass}
            />
          </Row>
          {allowTrim && (
            <Row label="Source in (s)">
              <input
                type="number"
                step={0.1}
                min={0}
                value={Number(timing.trimStart.toFixed(2))}
                onChange={(event) => onTimingChange({ trimStart: Number(event.target.value) })}
                className={inputClass}
              />
            </Row>
          )}
          <Row label="Motion">
            <select
              value={element.motion}
              onChange={(event) => onChange({ motion: event.target.value as StudioElement["motion"] })}
              className={inputClass}
            >
              {MOTION_KEYS.map((key) => (
                <option key={key} value={key}>
                  {MOTION_LABELS[key]}
                </option>
              ))}
            </select>
          </Row>
        </section>
      )}

      <section className="space-y-1.5 border-t border-border pt-3">
        <p className="label-caps">Transform</p>
        <div className="grid grid-cols-2 gap-1.5">
          <Row label="X">
            <input
              type="number"
              value={Math.round(element.x)}
              onChange={(event) => onChange({ x: Number(event.target.value) })}
              className={inputClass}
            />
          </Row>
          <Row label="Y">
            <input
              type="number"
              value={Math.round(element.y)}
              onChange={(event) => onChange({ y: Number(event.target.value) })}
              className={inputClass}
            />
          </Row>
          <Row label="W">
            <input
              type="number"
              value={Math.round(element.width)}
              onChange={(event) => onChange({ width: Number(event.target.value) })}
              className={inputClass}
            />
          </Row>
          <Row label="H">
            <input
              type="number"
              value={Math.round(element.height)}
              onChange={(event) => onChange({ height: Number(event.target.value) })}
              className={inputClass}
            />
          </Row>
        </div>
        <Row label="Rotation">
          <input
            type="range"
            min={-180}
            max={180}
            value={element.rotation}
            onChange={(event) => onChange({ rotation: Number(event.target.value) })}
            className="w-full accent-[var(--accent-ink)]"
          />
        </Row>
        <Row label="Opacity">
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(element.opacity * 100)}
            onChange={(event) => onChange({ opacity: Number(event.target.value) / 100 })}
            className="w-full accent-[var(--accent-ink)]"
          />
        </Row>
      </section>

      {text && (
        <section className="space-y-1.5 border-t border-border pt-3">
          <p className="label-caps">Text</p>
          <textarea
            value={text.content}
            onChange={(event) =>
              onChange({ text: { ...text, content: event.target.value } } as Partial<StudioVideoClip>)
            }
            rows={3}
            className="w-full resize-y rounded border border-input bg-transparent px-1.5 py-1 text-[11.5px] leading-snug outline-none focus-visible:border-ring"
          />
          <Row label="Font">
            <select
              value={text.fontFamily}
              onChange={(event) =>
                onChange({
                  text: { ...text, fontFamily: event.target.value as typeof text.fontFamily },
                } as Partial<StudioVideoClip>)
              }
              className={inputClass}
            >
              <option value="sans">Sans (Geist / Geist)</option>
              <option value="display">Serif (Newsreader)</option>
              <option value="mono">Mono</option>
            </select>
          </Row>
          <div className="grid grid-cols-2 gap-1.5">
            <Row label="Size">
              <input
                type="number"
                value={text.fontSize}
                onChange={(event) =>
                  onChange({ text: { ...text, fontSize: Number(event.target.value) } } as Partial<StudioVideoClip>)
                }
                className={inputClass}
              />
            </Row>
            <Row label="Weight">
              <select
                value={text.fontWeight}
                onChange={(event) =>
                  onChange({
                    text: { ...text, fontWeight: Number(event.target.value) as typeof text.fontWeight },
                  } as Partial<StudioVideoClip>)
                }
                className={inputClass}
              >
                {[400, 500, 600, 700].map((weight) => (
                  <option key={weight} value={weight}>
                    {weight}
                  </option>
                ))}
              </select>
            </Row>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              value={text.color}
              onChange={(event) =>
                onChange({ text: { ...text, color: event.target.value } } as Partial<StudioVideoClip>)
              }
              aria-label="Text colour"
              className="h-7 w-10 rounded border border-input bg-transparent"
            />
            <div className="ml-auto flex items-center gap-1">
              {(
                [
                  ["left", AlignLeft],
                  ["center", AlignCenter],
                  ["right", AlignRight],
                ] as const
              ).map(([align, Icon]) => (
                <button
                  key={align}
                  type="button"
                  aria-label={`Align ${align}`}
                  aria-pressed={text.align === align}
                  onClick={() =>
                    onChange({ text: { ...text, align } } as Partial<StudioVideoClip>)
                  }
                  className={cn(
                    "rounded border p-1",
                    text.align === align
                      ? "border-foreground/25 bg-muted"
                      : "border-transparent text-muted-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="size-3" />
                </button>
              ))}
            </div>
          </div>
          <Row label="Letter">
            <input
              type="number"
              step={0.5}
              value={text.letterSpacing}
              onChange={(event) =>
                onChange({
                  text: { ...text, letterSpacing: Number(event.target.value) },
                } as Partial<StudioVideoClip>)
              }
              className={inputClass}
            />
          </Row>
          <Row label="Line height">
            <input
              type="number"
              step={0.05}
              value={text.lineHeight}
              onChange={(event) =>
                onChange({
                  text: { ...text, lineHeight: Number(event.target.value) },
                } as Partial<StudioVideoClip>)
              }
              className={inputClass}
            />
          </Row>
          <Row label="Pad">
            <input
              type="number"
              value={text.padding}
              onChange={(event) =>
                onChange({ text: { ...text, padding: Number(event.target.value) } } as Partial<StudioVideoClip>)
              }
              className={inputClass}
            />
          </Row>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
              <input
                type="checkbox"
                checked={text.uppercase}
                onChange={(event) =>
                  onChange({ text: { ...text, uppercase: event.target.checked } } as Partial<StudioVideoClip>)
                }
                className="accent-[var(--accent-ink)]"
              />
              Uppercase
            </label>
            <label className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
              <input
                type="checkbox"
                checked={text.italic}
                onChange={(event) =>
                  onChange({ text: { ...text, italic: event.target.checked } } as Partial<StudioVideoClip>)
                }
                className="accent-[var(--accent-ink)]"
              />
              Italic
            </label>
          </div>
          <Row label="Chip">
            <input
              type="color"
              value={text.background && text.background.startsWith("#") ? text.background : "#141414"}
              onChange={(event) =>
                onChange({ text: { ...text, background: event.target.value } } as Partial<StudioVideoClip>)
              }
              aria-label="Text chip colour"
              className="h-7 w-10 rounded border border-input bg-transparent"
            />
          </Row>
          {text.background && (
            <button
              type="button"
              onClick={() =>
                onChange({ text: { ...text, background: null } } as Partial<StudioVideoClip>)
              }
              className="text-[10.5px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Remove chip
            </button>
          )}
        </section>
      )}

      {element.kind === "image" && (
        <section className="space-y-1.5 border-t border-border pt-3">
          <p className="label-caps">Image</p>
          <Row label="Fit">
            <select
              value={element.fit}
              onChange={(event) =>
                onChange({ fit: event.target.value as StudioElement["fit"] })
              }
              className={inputClass}
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
            </select>
          </Row>
          <Row label="Radius">
            <input
              type="number"
              min={0}
              value={element.radius}
              onChange={(event) => onChange({ radius: Number(event.target.value) })}
              className={inputClass}
            />
          </Row>
        </section>
      )}

      {shape && (
        <section className="space-y-1.5 border-t border-border pt-3">
          <p className="label-caps">Shape</p>
          <Row label="Type">
            <select
              value={shape.type}
              onChange={(event) =>
                onChange({
                  shape: { ...shape, type: event.target.value as (typeof SHAPES)[number] },
                } as Partial<StudioVideoClip>)
              }
              className={inputClass}
            >
              {SHAPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Fill">
            <input
              type="color"
              value={shape.fill.startsWith("#") ? shape.fill : "#141414"}
              onChange={(event) =>
                onChange({ shape: { ...shape, fill: event.target.value } } as Partial<StudioVideoClip>)
              }
              className="h-7 w-10 rounded border border-input bg-transparent"
            />
          </Row>
          <Row label="Stroke width">
            <input
              type="number"
              min={0}
              value={shape.strokeWidth}
              onChange={(event) =>
                onChange({
                  shape: { ...shape, strokeWidth: Number(event.target.value) },
                } as Partial<StudioVideoClip>)
              }
              className={inputClass}
            />
          </Row>
        </section>
      )}
    </div>
  );
}
