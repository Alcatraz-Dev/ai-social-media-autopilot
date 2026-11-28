import {
  createTextElement,
  newId,
  type StudioCanvas,
  type StudioElement,
  type StudioImageDocument,
  type StudioTextStyle,
} from "@/lib/studio/types";

/**
 * Starter layouts. They are plain documents, so everything is editable and
 * nothing is locked behind a template engine.
 */

interface TemplateInput {
  canvas: StudioCanvas;
  businessName: string;
}

function text(
  canvas: StudioCanvas,
  content: string,
  box: { x: number; y: number; w: number; h: number },
  style: Partial<StudioTextStyle>,
  motion: StudioElement["motion"] = "none",
): StudioElement {
  const element = createTextElement({
    x: Math.round(canvas.width * box.x),
    y: Math.round(canvas.height * box.y),
    width: Math.round(canvas.width * box.w),
    height: Math.round(canvas.height * box.h),
    motion,
  });
  element.text = {
    ...element.text!,
    content,
    ...style,
  };
  return element;
}

function rule(canvas: StudioCanvas, y: number, width: number, color = "#141414"): StudioElement {
  return {
    id: newId("sh"),
    kind: "shape",
    x: Math.round(canvas.width * 0.08),
    y: Math.round(canvas.height * y),
    width: Math.round(canvas.width * width),
    height: 3,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    fit: "cover",
    radius: 0,
    motion: "none",
    shape: { type: "line", fill: color, stroke: null, strokeWidth: 3 },
  };
}

export interface StudioTemplate {
  id: string;
  name: string;
  hint: string;
  build: (input: TemplateInput) => StudioImageDocument;
}

export const IMAGE_TEMPLATES: StudioTemplate[] = [
  {
    id: "quote",
    name: "Editorial quote",
    hint: "Serif headline, rule, attribution",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: "#f6f2ea" },
      elements: [
        text(canvas, "The part everyone skips is the part that works.", { x: 0.08, y: 0.22, w: 0.84, h: 0.36 }, {
          fontFamily: "display",
          fontSize: Math.round(canvas.width * 0.085),
          fontWeight: 500,
          letterSpacing: -1.5,
          lineHeight: 1.08,
          color: "#141414",
        }),
        rule(canvas, 0.64, 0.2),
        text(canvas, businessName || "Your studio", { x: 0.08, y: 0.68, w: 0.6, h: 0.08 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.032),
          fontWeight: 500,
          letterSpacing: 1.4,
          uppercase: true,
          color: "#56514a",
        }),
      ],
    }),
  },
  {
    id: "announcement",
    name: "Product announcement",
    hint: "Eyebrow, headline, CTA chip",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: "#141414" },
      elements: [
        text(canvas, "New this week", { x: 0.08, y: 0.14, w: 0.6, h: 0.06 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.03),
          fontWeight: 600,
          letterSpacing: 2,
          uppercase: true,
          color: "#b7b0a6",
        }),
        text(canvas, "Built for the work you actually do.", { x: 0.08, y: 0.24, w: 0.84, h: 0.3 }, {
          fontFamily: "display",
          fontSize: Math.round(canvas.width * 0.092),
          fontWeight: 500,
          letterSpacing: -2,
          lineHeight: 1.03,
          color: "#f7f3ec",
        }),
        text(canvas, "See it in the shop", { x: 0.08, y: 0.68, w: 0.4, h: 0.08 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.032),
          fontWeight: 600,
          background: "#5b52c9",
          color: "#ffffff",
          padding: 20,
          align: "center",
          letterSpacing: 0.2,
        }),
        text(canvas, businessName || "Your brand", { x: 0.08, y: 0.88, w: 0.6, h: 0.06 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.026),
          fontWeight: 500,
          letterSpacing: 1.2,
          uppercase: true,
          color: "#8d867c",
        }),
      ],
    }),
  },
  {
    id: "carousel",
    name: "Carousel cover",
    hint: "Big number, promise, swipe cue",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: "#eee7db" },
      elements: [
        text(canvas, "05", { x: 0.08, y: 0.1, w: 0.3, h: 0.16 }, {
          fontFamily: "display",
          fontSize: Math.round(canvas.width * 0.2),
          fontWeight: 500,
          letterSpacing: -4,
          color: "#5b52c9",
        }),
        text(canvas, "Things we changed after talking to 40 customers.", { x: 0.08, y: 0.34, w: 0.82, h: 0.32 }, {
          fontFamily: "display",
          fontSize: Math.round(canvas.width * 0.078),
          fontWeight: 500,
          letterSpacing: -1.6,
          lineHeight: 1.06,
          color: "#141414",
        }),
        rule(canvas, 0.78, 0.84, "#c9c0b1"),
        text(canvas, `Swipe → · ${businessName || "Your brand"}`, { x: 0.08, y: 0.82, w: 0.84, h: 0.07 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.03),
          fontWeight: 500,
          letterSpacing: 0.4,
          color: "#56514a",
        }),
      ],
    }),
  },
  {
    id: "story",
    name: "Story promo",
    hint: "Vertical, high contrast, one action",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: "#f6f2ea" },
      elements: [
        {
          id: newId("sh"),
          kind: "shape",
          x: 0,
          y: Math.round(canvas.height * 0.52),
          width: canvas.width,
          height: Math.round(canvas.height * 0.48),
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          fit: "cover",
          radius: 0,
          motion: "none",
          shape: { type: "rect", fill: "#141414", stroke: null, strokeWidth: 0 },
        },
        text(canvas, "Today only", { x: 0.08, y: 0.1, w: 0.7, h: 0.06 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.032),
          fontWeight: 600,
          letterSpacing: 2.4,
          uppercase: true,
          color: "#5b52c9",
        }),
        text(canvas, "A small thing that makes the whole week easier.", { x: 0.08, y: 0.58, w: 0.84, h: 0.22 }, {
          fontFamily: "display",
          fontSize: Math.round(canvas.width * 0.088),
          fontWeight: 500,
          letterSpacing: -1.8,
          lineHeight: 1.05,
          color: "#f7f3ec",
        }),
        text(canvas, "Tap the link", { x: 0.08, y: 0.84, w: 0.5, h: 0.07 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.034),
          fontWeight: 600,
          background: "#f7f3ec",
          color: "#141414",
          padding: 18,
          align: "center",
        }),
        text(canvas, businessName || "", { x: 0.62, y: 0.86, w: 0.3, h: 0.05 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.024),
          fontWeight: 500,
          align: "right",
          color: "#8d867c",
        }),
      ],
    }),
  },
];
