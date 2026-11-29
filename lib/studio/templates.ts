import { measureTextWidth, wrapText } from "@/lib/studio/svg";
import {
  createTextElement,
  DEFAULT_TRACKS,
  newId,
  type MotionKey,
  type StudioCanvas,
  type StudioElement,
  type StudioImageDocument,
  type StudioTextStyle,
  type StudioVideoClip,
  type StudioVideoDocument,
} from "@/lib/studio/types";

/**
 * Starter layouts. They are plain documents, so everything is editable and
 * nothing is locked behind a template engine.
 *
 * Copy inside a template is deliberately placeholder-shaped: it shows where a
 * line belongs and tells the editor what belongs there. No template invents a
 * statistic, price, review or customer name.
 */

const INK = "#141414";
const CREAM = "#f6f2ea";
const PAPER = "#fbf9f5";
const ACCENT = "#5b52c9";
const MUTED = "#8d867c";
const DARK = "#101014";
const LIGHT = "#f7f3ec";

export interface TemplateInput {
  canvas: StudioCanvas;
  businessName: string;
}

export type Box = { x: number; y: number; w: number; h: number };

export function box(canvas: StudioCanvas, area: Box) {
  return {
    x: Math.round(canvas.width * area.x),
    y: Math.round(canvas.height * area.y),
    width: Math.round(canvas.width * area.w),
    height: Math.round(canvas.height * area.h),
  };
}

export function text(
  canvas: StudioCanvas,
  content: string,
  area: Box,
  style: Partial<StudioTextStyle>,
  motion: MotionKey = "none",
): StudioElement {
  const element = createTextElement({
    ...box(canvas, area),
    motion,
  });
  element.text = {
    ...element.text!,
    content,
    ...style,
  };
  // Keep style values inside the document schema so every template stays a
  // valid, saveable project at any canvas size (a 4K canvas would otherwise
  // push font sizes past the limit).
  element.text.fontSize = clamp(element.text.fontSize, 8, 400);
  element.text.letterSpacing = clamp(element.text.letterSpacing, -10, 40);
  element.text.padding = clamp(element.text.padding, 0, 120);
  fitTextToBox(element);
  return element;
}

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Type is sized from the canvas width, but a box is sized from the canvas
 * height — so on a very wide, short canvas (1500x500) a headline scales past
 * its own box and renders across its neighbours. Shrink the type (and the chip
 * padding with it) until the wrapped block fits, using the renderer's own
 * measure so the check matches what gets drawn.
 */
export function fitTextToBox(element: StudioElement) {
  const style = element.text;
  if (!style) return;
  const content = style.uppercase ? style.content.toUpperCase() : style.content;
  const originalSize = Math.max(1, style.fontSize);
  const originalSpacing = style.letterSpacing;

  for (let attempt = 0; attempt < 48; attempt += 1) {
    const innerWidth = Math.max(16, element.width - style.padding * 2);
    const lines = wrapText(content, innerWidth, style.fontSize, style.fontFamily, style.letterSpacing);
    const widest = lines.reduce(
      (max, line) => Math.max(max, measureTextWidth(line, style.fontSize, style.fontFamily, style.letterSpacing)),
      0,
    );
    const blockHeight = lines.length * style.fontSize * style.lineHeight + style.padding * 2;
    if (blockHeight <= element.height && widest <= innerWidth + 1) return;

    const overflow = Math.max(blockHeight / Math.max(1, element.height), widest / Math.max(1, innerWidth));
    const next = Math.max(8, Math.floor(style.fontSize * Math.min(0.96, 1 / Math.max(1.01, overflow))));
    if (next === style.fontSize) return;
    const scale = next / style.fontSize;
    style.fontSize = next;
    style.padding = Math.max(0, Math.round(style.padding * scale));
    style.letterSpacing = originalSpacing * (next / originalSize);
    if (next === 8) return;
  }
}

export function chip(
  canvas: StudioCanvas,
  content: string,
  area: Box,
  style: Partial<StudioTextStyle> = {},
  motion: MotionKey = "pop",
): StudioElement {
  return text(
    canvas,
    content,
    area,
    {
      fontFamily: "sans",
      fontSize: Math.round(canvas.width * 0.034),
      fontWeight: 600,
      align: "center",
      background: ACCENT,
      color: "#ffffff",
      padding: Math.round(canvas.width * 0.024),
      letterSpacing: 0.2,
      ...style,
    },
    motion,
  );
}

export function shape(
  canvas: StudioCanvas,
  area: Box,
  fill: string,
  options: { radius?: number; type?: "rect" | "ellipse" | "line"; motion?: MotionKey } = {},
): StudioElement {
  return {
    id: newId("sh"),
    kind: "shape",
    ...box(canvas, area),
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    fit: "cover",
    radius: clamp(options.radius ?? 0, 0, 500),
    motion: options.motion ?? "none",
    shape: { type: options.type ?? "rect", fill, stroke: null, strokeWidth: 0 },
  };
}

export function rule(canvas: StudioCanvas, y: number, width: number, color = INK): StudioElement {
  return {
    id: newId("sh"),
    kind: "shape",
    x: Math.round(canvas.width * 0.08),
    y: Math.round(canvas.height * y),
    width: Math.round(canvas.width * width),
    // 4px is the document schema's minimum element size — a 3px rule saves
    // fine in the editor but fails on save.
    height: 4,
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

export function eyebrow(
  canvas: StudioCanvas,
  content: string,
  area: Box,
  color = MUTED,
  motion: MotionKey = "none",
): StudioElement {
  return text(
    canvas,
    content,
    area,
    {
      fontFamily: "sans",
      fontSize: Math.round(canvas.width * 0.03),
      fontWeight: 600,
      letterSpacing: 2.2,
      uppercase: true,
      color,
    },
    motion,
  );
}

/* ------------------------------------------------------------------ *
 * Image / post templates
 * ------------------------------------------------------------------ */

export type TemplateCategory =
  | "Essentials"
  | "Posts"
  | "Carousel"
  | "Stories"
  | "Image ads"
  | "Product"
  | "Seasonal"
  | "Premium";

export interface StudioTemplate {
  id: string;
  name: string;
  hint: string;
  category: TemplateCategory;
  build: (input: TemplateInput) => StudioImageDocument;
}

export const IMAGE_TEMPLATES: StudioTemplate[] = [
  {
    id: "quote",
    name: "Editorial quote",
    hint: "Serif headline, rule, attribution",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: CREAM },
      elements: [
        text(
          canvas,
          "The part everyone skips is the part that works.",
          { x: 0.08, y: 0.22, w: 0.84, h: 0.36 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.085),
            fontWeight: 500,
            letterSpacing: -1.5,
            lineHeight: 1.08,
            color: INK,
          },
        ),
        rule(canvas, 0.64, 0.2),
        text(
          canvas,
          businessName || "Your studio",
          { x: 0.08, y: 0.68, w: 0.6, h: 0.08 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.032),
            fontWeight: 500,
            letterSpacing: 1.4,
            uppercase: true,
            color: "#56514a",
          },
        ),
      ],
    }),
  },
  {
    id: "announcement",
    name: "Product announcement",
    hint: "Eyebrow, headline, CTA chip",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: INK },
      elements: [
        eyebrow(canvas, "New this week", { x: 0.08, y: 0.14, w: 0.6, h: 0.06 }, "#b7b0a6"),
        text(
          canvas,
          "Built for the work you actually do.",
          { x: 0.08, y: 0.24, w: 0.84, h: 0.3 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.092),
            fontWeight: 500,
            letterSpacing: -2,
            lineHeight: 1.03,
            color: LIGHT,
          },
        ),
        chip(canvas, "See it in the shop", { x: 0.08, y: 0.68, w: 0.4, h: 0.08 }),
        text(
          canvas,
          businessName || "Your brand",
          { x: 0.08, y: 0.88, w: 0.6, h: 0.06 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.026),
            fontWeight: 500,
            letterSpacing: 1.2,
            uppercase: true,
            color: MUTED,
          },
        ),
      ],
    }),
  },
  {
    id: "carousel",
    name: "Carousel cover",
    hint: "Big number, promise, swipe cue",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: "#eee7db" },
      elements: [
        text(
          canvas,
          "05",
          { x: 0.08, y: 0.1, w: 0.3, h: 0.16 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.2),
            fontWeight: 500,
            letterSpacing: -4,
            color: ACCENT,
          },
        ),
        text(
          canvas,
          "Things we changed after talking to 40 customers.",
          { x: 0.08, y: 0.34, w: 0.82, h: 0.32 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.078),
            fontWeight: 500,
            letterSpacing: -1.6,
            lineHeight: 1.06,
            color: INK,
          },
        ),
        rule(canvas, 0.78, 0.84, "#c9c0b1"),
        text(
          canvas,
          `Swipe → · ${businessName || "Your brand"}`,
          { x: 0.08, y: 0.82, w: 0.84, h: 0.07 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.03), fontWeight: 500, color: "#56514a" },
        ),
      ],
    }),
  },
  {
    id: "story",
    name: "Story promo",
    hint: "Vertical, high contrast, one action",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: CREAM },
      elements: [
        shape(canvas, { x: 0, y: 0.52, w: 1, h: 0.48 }, INK),
        eyebrow(canvas, "Today only", { x: 0.08, y: 0.1, w: 0.7, h: 0.06 }, ACCENT),
        text(
          canvas,
          "A small thing that makes the whole week easier.",
          { x: 0.08, y: 0.58, w: 0.84, h: 0.22 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.088),
            fontWeight: 500,
            letterSpacing: -1.8,
            lineHeight: 1.05,
            color: LIGHT,
          },
        ),
        chip(
          canvas,
          "Tap the link",
          { x: 0.08, y: 0.84, w: 0.5, h: 0.07 },
          { background: LIGHT, color: INK },
        ),
        text(
          canvas,
          businessName || "",
          { x: 0.62, y: 0.86, w: 0.3, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), fontWeight: 500, align: "right", color: MUTED },
        ),
      ],
    }),
  },
  {
    id: "stat",
    name: "Number card",
    hint: "One figure, one context line",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: PAPER },
      elements: [
        eyebrow(canvas, "The number", { x: 0.08, y: 0.14, w: 0.6, h: 0.06 }, MUTED),
        text(
          canvas,
          "40",
          { x: 0.08, y: 0.22, w: 0.84, h: 0.34 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.26),
            fontWeight: 500,
            letterSpacing: -6,
            lineHeight: 1,
            color: INK,
          },
        ),
        rule(canvas, 0.6, 0.24, ACCENT),
        text(
          canvas,
          "Replace “40” with the figure you can actually back up — and say where it came from.",
          { x: 0.08, y: 0.64, w: 0.78, h: 0.18 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.034),
            fontWeight: 400,
            lineHeight: 1.4,
            color: "#56514a",
          },
        ),
        text(
          canvas,
          businessName || "Source: your own data",
          { x: 0.08, y: 0.87, w: 0.7, h: 0.06 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), letterSpacing: 1.2, uppercase: true, color: MUTED },
        ),
      ],
    }),
  },
  {
    id: "testimonial",
    name: "Customer quote",
    hint: "Real words, name, accent bar",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: CREAM },
      elements: [
        shape(canvas, { x: 0.08, y: 0.16, w: 0.012, h: 0.56 }, ACCENT, { radius: 999 }),
        text(
          canvas,
          "“Put the sentence your customer actually said here — no paraphrase, with their permission.”",
          { x: 0.13, y: 0.18, w: 0.78, h: 0.44 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.062),
            fontWeight: 500,
            letterSpacing: -0.8,
            lineHeight: 1.14,
            color: INK,
          },
          "fade-up",
        ),
        text(
          canvas,
          "Name · Role, Company",
          { x: 0.13, y: 0.66, w: 0.7, h: 0.07 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.03), fontWeight: 600, color: "#3a3733" },
        ),
        text(
          canvas,
          businessName || "Your brand",
          { x: 0.13, y: 0.78, w: 0.6, h: 0.06 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), letterSpacing: 1.4, uppercase: true, color: MUTED },
        ),
      ],
    }),
  },
  {
    id: "minimal",
    name: "Minimal statement",
    hint: "Whitespace, centred type, small mark",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: "#ffffff" },
      elements: [
        eyebrow(canvas, businessName || "A note from the studio", { x: 0.12, y: 0.12, w: 0.76, h: 0.05 }, MUTED),
        text(
          canvas,
          "Fewer things. Done properly.",
          { x: 0.1, y: 0.4, w: 0.8, h: 0.2 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.092),
            fontWeight: 500,
            align: "center",
            letterSpacing: -2,
            lineHeight: 1.06,
            color: INK,
          },
          "fade-up",
        ),
        rule(canvas, 0.66, 0.1, INK),
        text(
          canvas,
          "One line of context, if it earns its place.",
          { x: 0.1, y: 0.7, w: 0.8, h: 0.08 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.03),
            align: "center",
            color: "#56514a",
          },
        ),
      ],
    }),
  },
  {
    id: "checklist",
    name: "Three-step list",
    hint: "Numbered rows, teachable format",
    category: "Essentials",
    build: ({ canvas, businessName }) => {
      const rows = [
        "Start with the smallest version",
        "Write down what actually happened",
        "Change one thing and repeat",
      ];
      return {
        kind: "image",
        version: 1,
        canvas: { ...canvas, background: PAPER },
        elements: [
          eyebrow(canvas, "Do this week", { x: 0.08, y: 0.12, w: 0.5, h: 0.05 }, ACCENT),
          text(
            canvas,
            "Three steps that move the needle.",
            { x: 0.08, y: 0.2, w: 0.84, h: 0.2 },
            {
              fontFamily: "display",
              fontSize: Math.round(canvas.width * 0.07),
              fontWeight: 500,
              letterSpacing: -1.4,
              lineHeight: 1.06,
              color: INK,
            },
          ),
          ...rows.flatMap((row, index) => {
            const y = 0.44 + index * 0.14;
            return [
              shape(canvas, { x: 0.08, y, w: 0.075, h: 0.055 }, INK, { radius: 999, type: "ellipse" }),
              text(
                canvas,
                String(index + 1),
                { x: 0.08, y, w: 0.075, h: 0.055 },
                {
                  fontFamily: "sans",
                  fontSize: Math.round(canvas.width * 0.028),
                  fontWeight: 700,
                  align: "center",
                  color: LIGHT,
                },
              ),
              text(
                canvas,
                row,
                { x: 0.18, y, w: 0.74, h: 0.055 },
                {
                  fontFamily: "sans",
                  fontSize: Math.round(canvas.width * 0.036),
                  fontWeight: 500,
                  color: "#2f2c28",
                },
              ),
            ];
          }),
          text(
            canvas,
            businessName || "",
            { x: 0.08, y: 0.9, w: 0.6, h: 0.05 },
            { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), letterSpacing: 1.2, uppercase: true, color: MUTED },
          ),
        ],
      };
    },
  },
  {
    id: "product",
    name: "Product spotlight",
    hint: "Photo slot, headline, CTA",
    category: "Essentials",
    build: ({ canvas }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: PAPER },
      elements: [
        text(
          canvas,
          "The one people keep reordering.",
          { x: 0.08, y: 0.1, w: 0.84, h: 0.14 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.07),
            fontWeight: 500,
            letterSpacing: -1.4,
            lineHeight: 1.05,
            color: INK,
          },
        ),
        shape(canvas, { x: 0.08, y: 0.28, w: 0.84, h: 0.46 }, "#e8e2d6", { radius: 28 }),
        text(
          canvas,
          "Drop your product photo here",
          { x: 0.16, y: 0.46, w: 0.68, h: 0.06 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.028),
            align: "center",
            // 2.9:1 on the #e8e2d6 photo slot was too faint to read.
            color: "#6f685d",
          },
        ),
        text(
          canvas,
          "One precise line about what it does.",
          { x: 0.08, y: 0.78, w: 0.84, h: 0.06 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.032), color: "#56514a" },
        ),
        chip(canvas, "See the details", { x: 0.08, y: 0.86, w: 0.44, h: 0.075 }),
      ],
    }),
  },
  {
    id: "beforeafter",
    name: "Before / after",
    hint: "Split canvas, honest labels",
    category: "Essentials",
    build: ({ canvas }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: CREAM },
      elements: [
        shape(canvas, { x: 0, y: 0, w: 0.5, h: 1 }, "#efe9dd"),
        shape(canvas, { x: 0.5, y: 0, w: 0.5, h: 1 }, INK),
        eyebrow(canvas, "Before", { x: 0.06, y: 0.1, w: 0.36, h: 0.05 }, "#6f675c"),
        text(
          canvas,
          "The old way",
          { x: 0.06, y: 0.4, w: 0.36, h: 0.16 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.06),
            fontWeight: 500,
            letterSpacing: -1,
            color: "#3a3733",
          },
        ),
        eyebrow(canvas, "After", { x: 0.56, y: 0.1, w: 0.36, h: 0.05 }, ACCENT),
        text(
          canvas,
          "The new way",
          { x: 0.56, y: 0.4, w: 0.36, h: 0.16 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.06),
            fontWeight: 500,
            letterSpacing: -1,
            color: LIGHT,
          },
        ),
        text(
          canvas,
          "Use the same framing and lighting on both sides. A before/after only works when it is honest.",
          { x: 0.56, y: 0.62, w: 0.36, h: 0.24 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.026),
            lineHeight: 1.45,
            color: "#c8c2b8",
          },
        ),
      ],
    }),
  },
  {
    id: "event",
    name: "Event card",
    hint: "Date, place, one action",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: DARK },
      elements: [
        eyebrow(canvas, "Thursday · 7pm", { x: 0.08, y: 0.12, w: 0.7, h: 0.05 }, ACCENT),
        text(
          canvas,
          "An evening for people who make things.",
          { x: 0.08, y: 0.22, w: 0.84, h: 0.26 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.086),
            fontWeight: 500,
            letterSpacing: -1.8,
            lineHeight: 1.05,
            color: LIGHT,
          },
        ),
        rule(canvas, 0.56, 0.84, "#2f2f36"),
        text(
          canvas,
          "Location line",
          { x: 0.08, y: 0.6, w: 0.6, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.03), fontWeight: 600, color: LIGHT },
        ),
        text(
          canvas,
          "Street, city · add the details that help people show up.",
          { x: 0.08, y: 0.66, w: 0.74, h: 0.07 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.026), color: "#a8a19a" },
        ),
        chip(canvas, "Save a seat", { x: 0.08, y: 0.8, w: 0.42, h: 0.075 }, { background: LIGHT, color: INK }),
        text(
          canvas,
          businessName || "",
          { x: 0.56, y: 0.84, w: 0.36, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), align: "right", color: MUTED },
        ),
      ],
    }),
  },
  {
    id: "bigtype",
    name: "Bold type",
    hint: "Full-bleed word, maximum contrast",
    category: "Essentials",
    build: ({ canvas, businessName }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: ACCENT },
      elements: [
        text(
          canvas,
          "STOP SCROLLING",
          { x: 0.06, y: 0.3, w: 0.88, h: 0.3 },
          {
            fontFamily: "display",
            // 0.18 overflowed the right edge once the real serif measured
            // wider than the SVG wrap estimate; 0.14 keeps a full word safe.
            fontSize: Math.round(canvas.width * 0.14),
            fontWeight: 500,
            letterSpacing: -2,
            lineHeight: 0.96,
            uppercase: true,
            color: "#ffffff",
          },
          "kinetic",
        ),
        text(
          canvas,
          "Then say the one true thing.",
          { x: 0.06, y: 0.62, w: 0.7, h: 0.08 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.032), color: "#ded9ff" },
        ),
        text(
          canvas,
          businessName || "",
          { x: 0.06, y: 0.86, w: 0.6, h: 0.06 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.026), letterSpacing: 1.6, uppercase: true, color: "#ded9ff" },
        ),
      ],
    }),
  },
];

/* ------------------------------------------------------------------ *
 * Static ad layouts
 *
 * These are the frameworks the ad concepts get assembled into. They are
 * deliberately objective-driven rather than decorative: an offer card, a
 * proof stack, a claim, features, a testimonial, a transformation.
 * ------------------------------------------------------------------ */

export interface AdTemplate {
  id: string;
  name: string;
  hint: string;
  objective: string;
  build: (input: AdTemplateInput) => StudioImageDocument;
}

export interface AdTemplateInput extends TemplateInput {
  headline?: string;
  subline?: string;
  cta?: string;
}

export const AD_TEMPLATES: AdTemplate[] = [
  {
    id: "offer-card",
    name: "Offer card",
    hint: "Eyebrow, offer, what's included, CTA",
    objective: "Sales",
    build: ({ canvas, businessName, headline = "The offer, in one line", subline = "What is included, plainly.", cta = "Get the offer" }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: CREAM },
      elements: [
        eyebrow(canvas, "Limited offer", { x: 0.08, y: 0.1, w: 0.6, h: 0.05 }, ACCENT),
        text(
          canvas,
          headline,
          { x: 0.08, y: 0.2, w: 0.84, h: 0.24 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.09),
            fontWeight: 500,
            letterSpacing: -2,
            lineHeight: 1.02,
            color: INK,
          },
          "fade-up",
        ),
        rule(canvas, 0.5, 0.2, INK),
        text(
          canvas,
          subline,
          { x: 0.08, y: 0.54, w: 0.74, h: 0.12 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.036), lineHeight: 1.4, color: "#56514a" },
        ),
        chip(canvas, cta, { x: 0.08, y: 0.72, w: 0.52, h: 0.085 }),
        text(
          canvas,
          businessName || "Your brand",
          { x: 0.08, y: 0.87, w: 0.6, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), letterSpacing: 1.4, uppercase: true, color: MUTED },
        ),
      ],
    }),
  },
  {
    id: "proof-stack",
    name: "Proof stack",
    hint: "Rating, real quote, CTA",
    objective: "Awareness",
    build: ({ canvas, businessName, headline = "4.9", subline = "Replace this with your real rating and review count.", cta = "Read the reviews" }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: DARK },
      elements: [
        text(
          canvas,
          headline,
          { x: 0.08, y: 0.12, w: 0.5, h: 0.18 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.17),
            fontWeight: 500,
            letterSpacing: -4,
            color: LIGHT,
          },
        ),
        text(
          canvas,
          "★★★★★",
          { x: 0.08, y: 0.3, w: 0.5, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.038), color: ACCENT },
        ),
        text(
          canvas,
          "“Use a sentence a customer actually wrote — with their permission.”",
          { x: 0.08, y: 0.4, w: 0.84, h: 0.26 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.058),
            fontWeight: 500,
            lineHeight: 1.16,
            letterSpacing: -0.8,
            color: LIGHT,
          },
          "fade-up",
        ),
        text(
          canvas,
          subline,
          { x: 0.08, y: 0.68, w: 0.7, h: 0.06 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.028), color: "#a8a19a" },
        ),
        chip(canvas, cta, { x: 0.08, y: 0.78, w: 0.48, h: 0.08 }),
        text(
          canvas,
          businessName || "",
          { x: 0.08, y: 0.9, w: 0.6, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), letterSpacing: 1.4, uppercase: true, color: MUTED },
        ),
      ],
    }),
  },
  {
    id: "bold-claim",
    name: "Bold claim",
    hint: "One sentence, huge, no clutter",
    objective: "Awareness",
    build: ({ canvas, businessName, headline = "One sentence that changes the decision.", cta = "Learn more" }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: ACCENT },
      elements: [
        text(
          canvas,
          headline,
          { x: 0.07, y: 0.24, w: 0.86, h: 0.34 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.1),
            fontWeight: 500,
            letterSpacing: -2.2,
            lineHeight: 1.0,
            color: "#ffffff",
          },
          "kinetic",
        ),
        text(
          canvas,
          cta,
          { x: 0.07, y: 0.68, w: 0.46, h: 0.08 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.034),
            fontWeight: 600,
            background: "#ffffff",
            color: INK,
            padding: Math.round(canvas.width * 0.024),
            align: "center",
          },
        ),
        text(
          canvas,
          businessName || "",
          { x: 0.07, y: 0.9, w: 0.6, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), letterSpacing: 1.4, uppercase: true, color: "#ded9ff" },
        ),
      ],
    }),
  },
  {
    id: "feature-trio",
    name: "Feature rows",
    hint: "Three claims, each with a reason",
    objective: "Consideration",
    build: ({ canvas, businessName, headline = "Three reasons it works", subline = "Keep each row to one idea.", cta = "See how it works" }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: PAPER },
      elements: [
        eyebrow(canvas, businessName || "Why it works", { x: 0.08, y: 0.08, w: 0.7, h: 0.05 }, MUTED),
        text(
          canvas,
          headline,
          { x: 0.08, y: 0.16, w: 0.84, h: 0.16 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.075),
            fontWeight: 500,
            letterSpacing: -1.6,
            lineHeight: 1.04,
            color: INK,
          },
        ),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.38 + index * 0.16;
          return [
            shape(canvas, { x: 0.08, y, w: 0.05, h: 0.036 }, ACCENT, { radius: 6 }),
            text(
              canvas,
              index === 0 ? "The first reason" : index === 1 ? "The second reason" : "The third reason",
              { x: 0.16, y: y - 0.02, w: 0.76, h: 0.05 },
              { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.036), fontWeight: 600, color: INK },
            ),
            text(
              canvas,
              subline,
              { x: 0.16, y: y + 0.03, w: 0.76, h: 0.05 },
              { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.027), color: "#6c655c" },
            ),
          ];
        }),
        chip(canvas, cta, { x: 0.08, y: 0.85, w: 0.5, h: 0.08 }),
      ],
    }),
  },
  {
    id: "testimonial-ad",
    name: "Testimonial ad",
    hint: "Quote first, CTA second",
    objective: "Retention",
    build: ({ canvas, businessName, headline = "The sentence your customer said.", subline = "Name · Role, Company", cta = "Start today" }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: CREAM },
      elements: [
        text(
          canvas,
          "“",
          { x: 0.06, y: 0.06, w: 0.2, h: 0.16 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.22),
            fontWeight: 500,
            color: ACCENT,
            lineHeight: 0.8,
          },
        ),
        text(
          canvas,
          headline,
          { x: 0.08, y: 0.24, w: 0.84, h: 0.32 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.068),
            fontWeight: 500,
            letterSpacing: -1,
            lineHeight: 1.12,
            color: INK,
          },
          "fade-up",
        ),
        text(
          canvas,
          subline,
          { x: 0.08, y: 0.6, w: 0.78, h: 0.06 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.03), fontWeight: 600, color: "#3a3733" },
        ),
        rule(canvas, 0.7, 0.84, "#ddd5c7"),
        chip(canvas, cta, { x: 0.08, y: 0.76, w: 0.5, h: 0.085 }),
        text(
          canvas,
          businessName || "",
          { x: 0.08, y: 0.9, w: 0.6, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), letterSpacing: 1.4, uppercase: true, color: MUTED },
        ),
      ],
    }),
  },
  {
    id: "before-after-ad",
    name: "Before / after ad",
    hint: "Split proof, same conditions",
    objective: "Consideration",
    build: ({ canvas, businessName, headline = "The change, side by side", subline = "Use identical framing on both sides.", cta = "See the process" }) => ({
      kind: "image",
      version: 1,
      canvas: { ...canvas, background: INK },
      elements: [
        shape(canvas, { x: 0, y: 0, w: 0.5, h: 0.84 }, "#1c1c22"),
        shape(canvas, { x: 0.5, y: 0, w: 0.5, h: 0.84 }, ACCENT),
        eyebrow(canvas, "Before", { x: 0.06, y: 0.08, w: 0.36, h: 0.05 }, "#a8a19a"),
        eyebrow(canvas, "After", { x: 0.56, y: 0.08, w: 0.36, h: 0.05 }, "#ded9ff"),
        text(
          canvas,
          headline,
          { x: 0.06, y: 0.4, w: 0.4, h: 0.2 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.05),
            fontWeight: 500,
            lineHeight: 1.1,
            color: LIGHT,
          },
        ),
        text(
          canvas,
          subline,
          { x: 0.56, y: 0.4, w: 0.38, h: 0.18 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.028),
            lineHeight: 1.45,
            color: "#ffffff",
          },
        ),
        text(
          canvas,
          cta,
          { x: 0.06, y: 0.87, w: 0.44, h: 0.08 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.034),
            fontWeight: 600,
            background: LIGHT,
            color: INK,
            padding: Math.round(canvas.width * 0.024),
            align: "center",
          },
        ),
        text(
          canvas,
          businessName || "",
          { x: 0.6, y: 0.89, w: 0.34, h: 0.05 },
          { fontFamily: "sans", fontSize: Math.round(canvas.width * 0.024), align: "right", color: MUTED },
        ),
      ],
    }),
  },
];

/* ------------------------------------------------------------------ *
 * Video / motion templates
 * ------------------------------------------------------------------ */

export interface VideoTemplate {
  id: string;
  name: string;
  hint: string;
  category: string;
  /** Colour the canvas should take once the template is applied. */
  background: string;
  duration: number;
  /** Second used for the preview still. */
  previewTime: number;
  build: (input: TemplateInput) => StudioVideoDocument;
}

export function toClip(
  element: StudioElement,
  start: number,
  duration: number,
  trackId = "overlay",
): StudioVideoClip {
  return {
    ...element,
    id: newId("cl"),
    trackId,
    type: element.kind,
    start,
    duration,
    trimStart: 0,
    trimEnd: null,
    volume: 1,
  };
}

export function videoDocument(
  canvas: StudioCanvas,
  background: string,
  duration: number,
  clips: StudioVideoClip[],
): StudioVideoDocument {
  return {
    kind: "video",
    version: 1,
    canvas: { ...canvas, background },
    duration,
    tracks: DEFAULT_TRACKS.map((track) => ({ ...track })),
    clips,
    originalAudio: true,
  };
}

/**
 * Replays a static ad layout as timed layers. The geometry is untouched — only
 * timing is added: colour blocks hold for the whole clip, content appears top to
 * bottom so the headline lands first, and the lowest element (the CTA) holds to
 * the end. That keeps one layout honest across both ad formats.
 */
export function adLayoutToVideo(
  doc: StudioImageDocument,
  options: { secondsPerBeat?: number; maxDuration?: number } = {},
): StudioVideoDocument {
  const { canvas } = doc;
  const isBackdrop = (element: StudioElement) =>
    element.width >= canvas.width * 0.98 && element.height >= canvas.height * 0.6;

  const ordered = doc.elements
    .map((element, index) => ({ element, index }))
    .filter((entry) => !isBackdrop(entry.element))
    .sort(
      (a, b) =>
        a.element.y - b.element.y || a.element.x - b.element.x || a.index - b.index,
    )
    .map((entry) => entry.element);

  const duration = Math.min(
    options.maxDuration ?? 15,
    Math.max(6, 2.2 + ordered.length * (options.secondsPerBeat ?? 1.6)),
  );
  const beat = (duration - 1.2) / Math.max(1, ordered.length);
  const clips: StudioVideoClip[] = [];

  for (const element of doc.elements) {
    if (isBackdrop(element)) clips.push(toClip({ ...element, motion: "none" }, 0, duration));
  }

  ordered.forEach((element, index) => {
    const start = Math.min(0.2 + index * beat, Math.max(0, duration - 0.8));
    const isLast = index === ordered.length - 1;
    const end = isLast ? duration : Math.min(duration, start + beat + 0.3);
    const motion =
      element.motion === "none" ? (element.text?.background ? "pop" : "fade-up") : element.motion;
    clips.push(toClip({ ...element, motion }, start, Math.max(0.6, end - start)));
  });

  return videoDocument(canvas, canvas.background, duration, clips);
}

/** Type styles tuned per aspect so a 16:9 and a 9:16 frame both look intentional. */
export function vTitle(canvas: StudioCanvas, area: Box, color: string, motion: MotionKey = "fade-up") {
  return (content: string) =>
    text(
      canvas,
      content,
      area,
      {
        fontFamily: "display",
        fontSize: Math.round(canvas.width * 0.1),
        fontWeight: 500,
        letterSpacing: Math.round(canvas.width * -0.002),
        lineHeight: 1.02,
        color,
      },
      motion,
    );
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: "kinetic-hook",
    name: "Kinetic hook",
    hint: "Three word-led beats, typewriter rhythm",
    category: "Essentials",
    background: DARK,
    duration: 10,
    previewTime: 3.4,
    build: ({ canvas, businessName }) => {
      const title = vTitle(canvas, { x: 0.08, y: 0.3, w: 0.84, h: 0.22 }, LIGHT);
      const beats = [
        "Nobody tells you this part",
        "The fix is smaller than you think",
        "Start with the one you can finish",
      ];
      return videoDocument(
        canvas,
        DARK,
        10,
        [
          toClip(title(beats[0]), 0.2, 2.6, "overlay"),
          toClip(
            text(
              canvas,
              beats[1],
              { x: 0.08, y: 0.32, w: 0.84, h: 0.22 },
              {
                fontFamily: "display",
                fontSize: Math.round(canvas.width * 0.088),
                fontWeight: 500,
                lineHeight: 1.04,
                letterSpacing: Math.round(canvas.width * -0.002),
                color: LIGHT,
              },
              "typewriter",
            ),
            3,
            3.2,
            "overlay",
          ),
          toClip(
            text(
              canvas,
              beats[2],
              { x: 0.08, y: 0.32, w: 0.84, h: 0.22 },
              {
                fontFamily: "display",
                fontSize: Math.round(canvas.width * 0.082),
                fontWeight: 500,
                lineHeight: 1.04,
                letterSpacing: Math.round(canvas.width * -0.002),
                color: LIGHT,
              },
              "kinetic",
            ),
            6.4,
            2.8,
            "overlay",
          ),
          toClip(
            text(
              canvas,
              businessName || "Your brand",
              { x: 0.08, y: 0.84, w: 0.6, h: 0.06 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.028),
                letterSpacing: Math.round(canvas.width * 0.001),
                uppercase: true,
                color: MUTED,
              },
              "fade",
            ),
            0.4,
            9,
            "overlay",
          ),
        ],
      );
    },
  },
  {
    id: "lower-third-story",
    name: "Lower-third story",
    hint: "Three captioned moments, brand mark held",
    category: "Essentials",
    background: DARK,
    duration: 12,
    previewTime: 2.6,
    build: ({ canvas, businessName }) => {
      const lines = ["The problem, named plainly", "What changed", "What to do next"];
      return videoDocument(
        canvas,
        DARK,
        12,
        [
          toClip(
            text(
              canvas,
              businessName || "Your brand",
              { x: 0.08, y: 0.1, w: 0.5, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.026),
                fontWeight: 600,
                letterSpacing: Math.round(canvas.width * 0.002),
                uppercase: true,
                color: MUTED,
              },
              "fade",
            ),
            0.2,
            11.6,
            "overlay",
          ),
          ...lines.map((line, index) =>
            toClip(
              text(
                canvas,
                line,
                { x: 0.06, y: 0.68, w: 0.86, h: 0.12 },
                {
                  fontFamily: "sans",
                  fontSize: Math.round(canvas.width * 0.046),
                  fontWeight: 600,
                  background: INK,
                  color: LIGHT,
                  padding: Math.round(canvas.width * 0.024),
                  letterSpacing: Math.round(canvas.width * 0.0002),
                },
                "lower-third",
              ),
              0.8 + index * 3.6,
              3.2,
              "overlay",
            ),
          ),
        ],
      );
    },
  },
  {
    id: "stat-stack",
    name: "Number stack",
    category: "Essentials",
    hint: "Three figures counting up to one CTA",
    background: CREAM,
    duration: 9,
    previewTime: 3.6,
    build: ({ canvas }) => {
      const figures = [
        ["3×", "faster to publish"],
        ["1", "library, every channel"],
        ["0", "extra tools to learn"],
      ] as const;
      return videoDocument(
        canvas,
        CREAM,
        9,
        figures.flatMap(([figure, label], index) => {
          const start = 0.3 + index * 2.6;
          return [
            toClip(
              text(
                canvas,
                figure,
                { x: 0.08, y: 0.28, w: 0.5, h: 0.26 },
                {
                  fontFamily: "display",
                  fontSize: Math.round(canvas.width * 0.22),
                  fontWeight: 500,
                  letterSpacing: Math.round(canvas.width * -0.006),
                  color: ACCENT,
                },
                "pop",
              ),
              start,
              2.4,
              "overlay",
            ),
            toClip(
              text(
                canvas,
                label,
                { x: 0.08, y: 0.56, w: 0.7, h: 0.08 },
                {
                  fontFamily: "sans",
                  fontSize: Math.round(canvas.width * 0.038),
                  fontWeight: 500,
                  color: "#3a3733",
                },
                "fade-up",
              ),
              start + 0.15,
              2.3,
              "overlay",
            ),
          ];
        }),
      );
    },
  },
  {
    id: "countdown",
    name: "Three-second countdown",
    category: "Essentials",
    hint: "3 · 2 · 1 then the action",
    background: ACCENT,
    duration: 8,
    previewTime: 1.2,
    build: ({ canvas, businessName }) => {
      const numbers = ["3", "2", "1"];
      return videoDocument(
        canvas,
        ACCENT,
        8,
        [
          ...numbers.map((number, index) =>
            toClip(
              text(
                canvas,
                number,
                { x: 0.1, y: 0.22, w: 0.8, h: 0.4 },
                {
                  fontFamily: "display",
                  fontSize: Math.round(canvas.width * 0.34),
                  fontWeight: 500,
                  align: "center",
                  lineHeight: 1,
                  color: "#ffffff",
                },
                "pop",
              ),
              index * 1.4,
              1.35,
              "overlay",
            ),
          ),
          toClip(
            text(
              canvas,
              "Now the offer",
              { x: 0.08, y: 0.5, w: 0.84, h: 0.14 },
              {
                fontFamily: "display",
                fontSize: Math.round(canvas.width * 0.1),
                fontWeight: 500,
                align: "center",
                lineHeight: 1.04,
                color: "#ffffff",
              },
              "kinetic",
            ),
            4.4,
            2.2,
            "overlay",
          ),
          toClip(
            text(
              canvas,
              "Tap to claim",
              { x: 0.24, y: 0.68, w: 0.52, h: 0.09 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.038),
                fontWeight: 600,
                background: "#ffffff",
                color: INK,
                padding: Math.round(canvas.width * 0.026),
                align: "center",
              },
              "pop",
            ),
            4.6,
            3.2,
            "overlay",
          ),
          toClip(
            text(
              canvas,
              businessName || "",
              { x: 0.2, y: 0.86, w: 0.6, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.026),
                align: "center",
                color: "#ded9ff",
              },
              "fade",
            ),
            0.3,
            7.4,
            "overlay",
          ),
        ],
      );
    },
  },
  {
    id: "title-card",
    name: "Title card",
    category: "Essentials",
    hint: "One hold, one subtitle, quiet",
    background: DARK,
    duration: 6,
    previewTime: 2.4,
    build: ({ canvas, businessName }) => {
      const title = vTitle(
        canvas,
        { x: 0.1, y: 0.36, w: 0.8, h: 0.18 },
        LIGHT,
        "blur-in",
      );
      return videoDocument(
        canvas,
        DARK,
        6,
        [
          toClip(title("Say it once, clearly"), 0.4, 5.2, "overlay"),
          toClip(
            text(
              canvas,
              "A subtitle for the part people miss.",
              { x: 0.1, y: 0.58, w: 0.72, h: 0.07 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.032),
                lineHeight: 1.3,
                color: "#b7b0a6",
              },
              "fade-up",
            ),
            1.2,
            4.4,
            "overlay",
          ),
          toClip(
            text(
              canvas,
              businessName || "",
              { x: 0.1, y: 0.82, w: 0.6, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.024),
                letterSpacing: Math.round(canvas.width * 0.002),
                uppercase: true,
                color: MUTED,
              },
              "fade",
            ),
            0.6,
            5,
            "overlay",
          ),
        ],
      );
    },
  },
  {
    id: "promo-sweep",
    name: "Promo sweep",
    category: "Essentials",
    hint: "Accent bar wipes in behind the CTA",
    background: CREAM,
    duration: 8,
    previewTime: 4.4,
    build: ({ canvas, businessName }) => {
      const headline = vTitle(
        canvas,
        { x: 0.08, y: 0.24, w: 0.84, h: 0.22 },
        INK,
        "slide-left",
      );
      return videoDocument(
        canvas,
        CREAM,
        8,
        [
          toClip(
            text(
              canvas,
              "This week only",
              { x: 0.08, y: 0.14, w: 0.5, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.028),
                fontWeight: 600,
                letterSpacing: Math.round(canvas.width * 0.002),
                uppercase: true,
                color: ACCENT,
              },
              "fade",
            ),
            0.2,
            7.6,
            "overlay",
          ),
          // The headline holds through the CTA so the frame is never just a bar.
          toClip(headline("The reason to act now"), 0.4, 5.2, "overlay"),
          toClip(
            shape(canvas, { x: 0.08, y: 0.56, w: 0.62, h: 0.1 }, ACCENT, { radius: 999, motion: "wipe" }),
            3.4,
            2.4,
            "overlay",
          ),
          toClip(
            text(
              canvas,
              "Tap the link to see it",
              { x: 0.08, y: 0.56, w: 0.62, h: 0.1 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.034),
                fontWeight: 600,
                align: "center",
                color: "#ffffff",
              },
              "fade",
            ),
            3.9,
            2.2,
            "overlay",
          ),
          toClip(
            text(
              canvas,
              businessName || "",
              { x: 0.08, y: 0.86, w: 0.6, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.024),
                letterSpacing: Math.round(canvas.width * 0.002),
                uppercase: true,
                color: MUTED,
              },
              "fade",
            ),
            0.3,
            7.5,
            "overlay",
          ),
        ],
      );
    },
  },
];
