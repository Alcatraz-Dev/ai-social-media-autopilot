import type { EditPlan } from "@/lib/studio/ai";
import {
  CANVAS_PRESETS,
  createTextElement,
  newId,
  type MotionKey,
  type StudioDocument,
  type StudioElement,
  type StudioImageDocument,
  type StudioTextStyle,
  type StudioVideoClip,
  type StudioVideoDocument,
} from "@/lib/studio/types";
import type { AdConcept } from "@/lib/studio/ai";

/**
 * Deterministic composition code. This assembles editable documents from a plan
 * or a concept — it never claims to generate footage, and the UI labels the
 * result "assembled", not "AI generated".
 */

const ROLE_STYLE: Record<
  "title" | "subtitle" | "lower-third" | "caption" | "cta" | "highlight",
  { style: Partial<StudioTextStyle>; motion: MotionKey; height: number }
> = {
  title: {
    style: { fontFamily: "display", fontSize: 104, fontWeight: 500, letterSpacing: -2, lineHeight: 1.02 },
    motion: "fade-up",
    height: 330,
  },
  subtitle: {
    style: { fontFamily: "sans", fontSize: 46, fontWeight: 400, lineHeight: 1.3 },
    motion: "fade",
    height: 180,
  },
  "lower-third": {
    style: {
      fontFamily: "sans",
      fontSize: 44,
      fontWeight: 600,
      background: "#141414",
      color: "#f7f3ec",
      padding: 22,
      letterSpacing: 0,
    },
    motion: "lower-third",
    height: 150,
  },
  caption: {
    style: {
      fontFamily: "sans",
      fontSize: 42,
      fontWeight: 600,
      background: "rgba(0,0,0,0.62)",
      color: "#ffffff",
      padding: 18,
      align: "center",
    },
    motion: "fade",
    height: 150,
  },
  cta: {
    style: {
      fontFamily: "sans",
      fontSize: 46,
      fontWeight: 600,
      background: "#5b52c9",
      color: "#ffffff",
      padding: 24,
      align: "center",
      letterSpacing: 0.2,
    },
    motion: "pop",
    height: 140,
  },
  highlight: {
    style: {
      fontFamily: "sans",
      fontSize: 58,
      fontWeight: 700,
      letterSpacing: -0.5,
    },
    motion: "slide-left",
    height: 190,
  },
};

function positionFor(
  position: "top" | "center" | "bottom",
  canvas: { width: number; height: number },
  height: number,
) {
  const top = position === "top" ? canvas.height * 0.09 : position === "center" ? canvas.height * 0.38 : canvas.height * 0.7;
  return { x: Math.round(canvas.width * 0.08), y: Math.round(top), width: Math.round(canvas.width * 0.84), height };
}

function textFromRole(
  role: keyof typeof ROLE_STYLE,
  content: string,
  canvas: { width: number; height: number },
  position: "top" | "center" | "bottom",
  motion?: MotionKey,
  color = "#141414",
): StudioElement {
  const spec = ROLE_STYLE[role];
  const box = positionFor(position, canvas, spec.height);
  const element = createTextElement({
    ...box,
    id: newId("tx"),
    motion: motion ?? spec.motion,
  });
  element.text = {
    ...element.text!,
    ...spec.style,
    color: role === "lower-third" || role === "caption" || role === "cta" ? (spec.style.color ?? color) : color,
    content,
  };
  return element;
}

const ASPECT_PRESET: Record<string, number> = { "9:16": 8, "1:1": 9, "4:5": 1, "16:9": 7 };

export function applyEditPlan(doc: StudioDocument, plan: EditPlan): StudioDocument {
  const next: StudioDocument = structuredClone(doc);

  for (const operation of plan.operations) {
    if (operation.kind === "aspect") {
      const preset = CANVAS_PRESETS[ASPECT_PRESET[operation.aspect]];
      if (!preset) continue;
      const ratioX = preset.width / next.canvas.width;
      const ratioY = preset.height / next.canvas.height;
      next.canvas = { ...next.canvas, width: preset.width, height: preset.height };
      if (next.kind === "image") {
        next.elements = next.elements.map((element) => ({
          ...element,
          x: Math.round(element.x * ratioX),
          y: Math.round(element.y * ratioY),
          width: Math.round(element.width * ratioX),
          height: Math.round(element.height * ratioY),
          text: element.text
            ? { ...element.text, fontSize: Math.round(element.text.fontSize * Math.min(ratioX, ratioY)) }
            : element.text,
        }));
      } else {
        next.clips = next.clips.map((clip) => ({
          ...clip,
          x: Math.round(clip.x * ratioX),
          y: Math.round(clip.y * ratioY),
          width: Math.round(clip.width * ratioX),
          height: Math.round(clip.height * ratioY),
          text: clip.text
            ? { ...clip.text, fontSize: Math.round(clip.text.fontSize * Math.min(ratioX, ratioY)) }
            : clip.text,
        }));
      }
    }

    if (operation.kind === "trim") {
      if (next.kind === "video") next.duration = operation.seconds;
    }

    if (operation.kind === "text") {
      if (next.kind === "image") {
        const element = textFromRole(
          operation.role,
          operation.content,
          next.canvas,
          operation.position,
          operation.motion,
        );
        next.elements = [...next.elements, element];
      } else {
        const duration = Math.min(operation.duration, next.duration);
        const start = Math.min(operation.start, Math.max(0, next.duration - 0.6));
        const element = textFromRole(
          operation.role,
          operation.content,
          next.canvas,
          operation.position,
          operation.motion,
        );
        const clip: StudioVideoClip = {
          ...element,
          trackId: "overlay",
          type: "text",
          start,
          duration: Math.max(0.6, duration),
          trimStart: 0,
          trimEnd: null,
          volume: 1,
        };
        next.clips = [...next.clips, clip];
      }
    }
  }

  return next;
}

export function buildAdDocument(input: {
  kind: "video" | "image";
  concept: AdConcept;
  canvas: { width: number; height: number; background: string };
  productMediaId?: string | null;
  productSrc?: string | null;
}): StudioDocument {
  const { concept, canvas } = input;
  const beats = concept.beats.length > 0 ? concept.beats : [{ overlay: concept.hook, detail: "" }];

  if (input.kind === "image") {
    // Static ads stack top → middle → lower → CTA so nothing overlaps.
    const elements: StudioElement[] = [];
    elements.push(
      textFromRole("title", concept.hook, canvas, "top", "fade-up", "#141414"),
    );
    beats.slice(0, 2).forEach((beat, index) => {
      const element = textFromRole(
        "highlight",
        beat.overlay,
        canvas,
        "center",
        "slide-left",
        "#3a3733",
      );
      element.y = Math.round(canvas.height * (index === 0 ? 0.42 : 0.56));
      element.height = Math.round(canvas.height * 0.1);
      element.text = { ...element.text!, fontSize: Math.round(canvas.width * 0.05) };
      elements.push(element);
    });
    const cta = textFromRole("cta", concept.cta, canvas, "bottom", "pop");
    cta.y = Math.round(canvas.height * 0.78);
    elements.push(cta);
    if (input.productMediaId) {
      elements.push({
        id: newId("im"),
        kind: "image",
        x: Math.round(canvas.width * 0.62),
        y: Math.round(canvas.height * 0.52),
        width: Math.round(canvas.width * 0.3),
        height: Math.round(canvas.width * 0.3),
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        mediaId: input.productMediaId,
        src: input.productSrc ?? null,
        fit: "cover",
        radius: 24,
        motion: "pop",
      });
    }
    return {
      kind: "image",
      version: 1,
      canvas,
      elements,
    } satisfies StudioImageDocument;
  }

  const beatSeconds = 2.6;
  const duration = Math.min(60, 2.4 + beats.length * beatSeconds + 2.2);
  const clips: StudioVideoClip[] = [];

  if (input.productMediaId) {
    const imageClip: StudioVideoClip = {
      id: newId("im"),
      kind: "image",
      trackId: "main",
      type: "image",
      start: 0,
      duration,
      trimStart: 0,
      trimEnd: null,
      volume: 1,
      x: 0,
      y: 0,
      width: canvas.width,
      height: canvas.height,
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      mediaId: input.productMediaId,
      src: input.productSrc ?? null,
      fit: "cover",
      radius: 0,
      motion: "none",
    };
    clips.push(imageClip);
  }

  const title = textFromRole("title", concept.hook, canvas, "center", "fade-up");
  clips.push({
    ...title,
    trackId: "overlay",
    type: "text",
    start: 0.3,
    duration: 2.4,
    trimStart: 0,
    trimEnd: null,
    volume: 1,
  });

  beats.forEach((beat, index) => {
    const start = 2.2 + index * beatSeconds;
    const element = textFromRole(
      index === 0 ? "lower-third" : "highlight",
      beat.overlay,
      canvas,
      index % 2 === 0 ? "bottom" : "center",
      index === 0 ? "lower-third" : "slide-left",
      index === 0 ? "#f7f3ec" : "#141414",
    );
    clips.push({
      ...element,
      id: newId("tx"),
      trackId: "overlay",
      type: "text",
      start,
      duration: beatSeconds,
      trimStart: 0,
      trimEnd: null,
      volume: 1,
    });
  });

  const cta = textFromRole("cta", concept.cta, canvas, "bottom", "pop");
  clips.push({
    ...cta,
    id: newId("tx"),
    trackId: "overlay",
    type: "text",
    start: Math.max(0, duration - 2.4),
    duration: 2.2,
    trimStart: 0,
    trimEnd: null,
    volume: 1,
  });

  return {
    kind: "video",
    version: 1,
    canvas,
    duration,
    tracks: [
      { id: "main", name: "Main video", kind: "video", muted: false, hidden: false },
      { id: "overlay", name: "Overlays", kind: "overlay", muted: false, hidden: false },
    ],
    clips,
    originalAudio: true,
  } satisfies StudioVideoDocument;
}

export function defaultAdCanvas(kind: "video" | "image", platform: string) {
  const vertical = ["tiktok", "instagram", "youtube"].includes(platform) && platform !== "linkedin";
  if (kind === "video") {
    return vertical
      ? { width: 1080, height: 1920, background: "#101014" }
      : { width: 1920, height: 1080, background: "#101014" };
  }
  return platform === "linkedin"
    ? { width: 1200, height: 627, background: "#f6f2ea" }
    : { width: 1080, height: 1350, background: "#f6f2ea" };
}
