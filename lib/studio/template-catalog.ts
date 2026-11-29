import {
  adLayoutToVideo,
  rule,
  shape,
  text,
  toClip,
  videoDocument,
  IMAGE_TEMPLATES as ESSENTIAL_IMAGE_TEMPLATES,
  AD_TEMPLATES as ESSENTIAL_AD_TEMPLATES,
  VIDEO_TEMPLATES as ESSENTIAL_VIDEO_TEMPLATES,
  type AdTemplate,
  type StudioTemplate,
  type TemplateCategory,
  type TemplateInput,
  type VideoTemplate,
} from "@/lib/studio/templates";
import type {
  MotionKey,
  StudioCanvas,
  StudioElement,
  StudioImageDocument,
  StudioTextStyle,
  StudioVideoClip,
  StudioVideoDocument,
} from "@/lib/studio/types";

/**
 * The template library.
 *
 * Every entry is still a plain document — nothing here is a rendered image or
 * a locked preset. A "template" is a layout family crossed with a colour
 * theme, which is how a real library stays both large and coherent: the
 * structure is designed once and checked once, and the themes carry the
 * variety.
 *
 * Copy is deliberately placeholder-shaped. A template shows where a line goes
 * and what kind of line belongs there; it never invents a statistic, a price,
 * a review, a discount or a customer name.
 */

export type Area = { x: number; y: number; w: number; h: number };

interface Theme {
  id: string;
  name: string;
  bg: string;
  ink: string;
  soft: string;
  accent: string;
  onAccent: string;
  panel: string;
  onPanel: string;
  dark: boolean;
}

const THEMES: Theme[] = [
  {
    id: "cream",
    name: "Cream",
    bg: "#f6f2ea",
    ink: "#141414",
    soft: "#5b564e",
    accent: "#4d44bd",
    onAccent: "#ffffff",
    panel: "#e9dfd0",
    onPanel: "#3a332b",
    dark: false,
  },
  {
    id: "ink",
    name: "Ink",
    bg: "#101014",
    ink: "#f7f3ec",
    soft: "#aaa39b",
    accent: "#b3aaff",
    onAccent: "#14142a",
    panel: "#1e1e26",
    onPanel: "#f0ece4",
    dark: true,
  },
  {
    id: "sage",
    name: "Sage",
    bg: "#e9eee5",
    ink: "#1b2a20",
    soft: "#4b5c50",
    accent: "#2c6a4b",
    onAccent: "#ffffff",
    panel: "#d5e0cf",
    onPanel: "#24352a",
    dark: false,
  },
  {
    id: "clay",
    name: "Clay",
    bg: "#f8e8dd",
    ink: "#2a1a13",
    soft: "#6a4738",
    accent: "#a8402a",
    onAccent: "#ffffff",
    panel: "#efd2c2",
    onPanel: "#3a241b",
    dark: false,
  },
  {
    id: "slate",
    name: "Slate",
    bg: "#e8ecf3",
    ink: "#111827",
    soft: "#4a5465",
    accent: "#284a8c",
    onAccent: "#ffffff",
    panel: "#d5dce9",
    onPanel: "#1b2433",
    dark: false,
  },
  {
    id: "citrus",
    name: "Citrus",
    bg: "#fff6dd",
    ink: "#221b00",
    soft: "#6b5518",
    accent: "#7a3ec9",
    onAccent: "#ffffff",
    panel: "#f6e7b8",
    onPanel: "#33280a",
    dark: false,
  },
  {
    // The dark editorial theme: near-black paper, warm ink, a brass accent.
    // Kept for the premium set, where a dark cut reads as considered rather
    // than as a different product.
    id: "midnight",
    name: "Midnight",
    bg: "#0c0c10",
    ink: "#f4f0e6",
    soft: "#a8a094",
    accent: "#e0b467",
    onAccent: "#1b1408",
    panel: "#191920",
    onPanel: "#ece6da",
    dark: true,
  },
];

const THEME_BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]));

const ALL_THEMES = THEMES.map((theme) => theme.id);
const FOUR = ["cream", "ink", "sage", "clay"];
const FIVE = ["cream", "ink", "sage", "clay", "slate"];
/** The premium set adds the dark editorial theme to the five house themes. */
const PREMIUM_SIX = [...FIVE, "midnight"];

function themesFor(ids: string[] | undefined): Theme[] {
  return (ids ?? ALL_THEMES).map((id) => THEME_BY_ID.get(id)!).filter(Boolean);
}

/* ------------------------------------------------------------------ *
 * Type helpers
 * ------------------------------------------------------------------ */

function document(canvas: StudioCanvas, theme: Theme, elements: StudioElement[]): StudioImageDocument {
  return { kind: "image", version: 1, canvas: { ...canvas, background: theme.bg }, elements };
}

/** Headline type, sized from the canvas width like the rest of the studio. */
function heading(
  canvas: StudioCanvas,
  theme: Theme,
  content: string,
  area: Area,
  size: number,
  extra: Partial<StudioTextStyle> = {},
  motion: MotionKey = "fade-up",
) {
  const scale = clampNumber(size, 0.026, 0.24);
  return text(
    canvas,
    content,
    area,
    {
      fontFamily: "display",
      fontSize: Math.round(canvas.width * scale),
      fontWeight: 500,
      letterSpacing: Math.round(canvas.width * -0.0016),
      lineHeight: 1.06,
      color: theme.ink,
      ...extra,
    },
    motion,
  );
}

function body(
  canvas: StudioCanvas,
  theme: Theme,
  content: string,
  area: Area,
  size = 0.034,
  extra: Partial<StudioTextStyle> = {},
) {
  return text(canvas, content, area, {
    fontFamily: "sans",
    fontSize: Math.round(canvas.width * size),
    fontWeight: 400,
    lineHeight: 1.45,
    color: theme.soft,
    ...extra,
  });
}

/** All-caps label: the small line that names the section. */
function stamp(
  canvas: StudioCanvas,
  theme: Theme,
  content: string,
  area: Area,
  color = theme.accent,
  align: StudioTextStyle["align"] = "left",
) {
  return text(canvas, content, area, {
    fontFamily: "sans",
    fontSize: Math.round(canvas.width * 0.026),
    fontWeight: 600,
    letterSpacing: Math.round(canvas.width * 0.0022),
    uppercase: true,
    color,
    align,
  });
}

function cta(
  canvas: StudioCanvas,
  theme: Theme,
  content: string,
  area: Area,
  tone: "accent" | "ink" | "paper" = "accent",
  motion: MotionKey = "pop",
) {
  const fill = tone === "accent" ? theme.accent : tone === "ink" ? theme.ink : theme.bg;
  const color = tone === "accent" ? theme.onAccent : tone === "ink" ? theme.bg : theme.ink;
  return text(
    canvas,
    content,
    area,
    {
      fontFamily: "sans",
      fontSize: Math.round(canvas.width * 0.031),
      fontWeight: 600,
      align: "center",
      color,
      background: fill,
      padding: Math.round(canvas.width * 0.022),
      letterSpacing: 0.2,
    },
    motion,
  );
}

function brandMark(
  canvas: StudioCanvas,
  theme: Theme,
  content: string,
  area: Area,
  align: StudioTextStyle["align"] = "left",
) {
  return text(
    canvas,
    content || "Your brand",
    area,
    {
      fontFamily: "sans",
      fontSize: Math.round(canvas.width * 0.023),
      fontWeight: 600,
      letterSpacing: Math.round(canvas.width * 0.0016),
      uppercase: true,
      color: theme.soft,
      align,
    },
    "fade",
  );
}

function panel(canvas: StudioCanvas, area: Area, fill: string, radius = 0, motion: MotionKey = "none") {
  return shape(canvas, area, fill, {
    radius: Math.round(canvas.width * clampNumber(radius, 0, 0.2)),
    motion,
  });
}

/** A 4px line — the schema minimum, so a hairline still saves. */
function line(canvas: StudioCanvas, area: Area, color: string) {
  const element = shape(canvas, { ...area, h: Math.max(area.h, 4 / canvas.height) }, color, {
    type: "line",
  });
  element.shape = { type: "line", fill: color, stroke: null, strokeWidth: Math.max(2, Math.round(canvas.width * 0.002)) };
  return element;
}

function dot(canvas: StudioCanvas, area: Area, fill: string) {
  return shape(canvas, area, fill, { type: "ellipse" });
}

function clampNumber(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/* ------------------------------------------------------------------ *
 * Families
 * ------------------------------------------------------------------ */

interface FamilyContext {
  canvas: StudioCanvas;
  theme: Theme;
  brand: string;
  /** Slide index for the families that repeat (carousel points). */
  beat?: number;
}

interface ImageFamily {
  id: string;
  name: string;
  hint: string;
  category: TemplateCategory;
  /** Which themes this family is published in. */
  themes?: string[];
  /** Ad-creator objective; absent for non-ad families. */
  objective?: string;
  build: (input: FamilyContext) => StudioImageDocument;
}

function expandImages(families: ImageFamily[]): StudioTemplate[] {
  return families.flatMap((family) =>
    themesFor(family.themes).map((theme) => ({
      id: `${family.id}-${theme.id}`,
      name: `${family.name} · ${theme.name}`,
      hint: family.hint,
      category: family.category,
      build: ({ canvas, businessName }: TemplateInput) =>
        family.build({ canvas, theme, brand: businessName }),
    })),
  );
}

function expandAds(families: ImageFamily[]): AdTemplate[] {
  return families.flatMap((family) =>
    themesFor(family.themes).map((theme) => ({
      id: `lib-${family.id}-${theme.id}`,
      name: `${family.name} · ${theme.name}`,
      hint: family.hint,
      objective: family.objective ?? "Awareness",
      build: ({ canvas, businessName }: TemplateInput) =>
        family.build({ canvas, theme, brand: businessName }),
    })),
  );
}

/* ------------------------------------------------------------------ *
 * Posts — 10 families × 4 themes = 40
 * ------------------------------------------------------------------ */

const POST_FAMILIES: ImageFamily[] = [
  {
    id: "post-quote",
    name: "Editorial quote",
    hint: "One line worth pausing for, a rule, the attribution",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Point of view", { x: 0.08, y: 0.12, w: 0.5, h: 0.045 }),
        heading(canvas, theme, "The part everyone skips is the part that works.", { x: 0.08, y: 0.21, w: 0.84, h: 0.33 }, 0.084),
        rule(canvas, 0.6, 0.18, theme.accent),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.65, w: 0.62, h: 0.05 }),
      ]),
  },
  {
    id: "post-announce",
    name: "Announcement",
    hint: "Badge, headline, one supporting line, CTA",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        cta(canvas, theme, "Announcement", { x: 0.08, y: 0.09, w: 0.33, h: 0.055 }, "accent", "pop"),
        heading(canvas, theme, "Something worth telling people about.", { x: 0.08, y: 0.23, w: 0.84, h: 0.26 }, 0.092),
        body(canvas, theme, "One sentence on what changed and who it is for.", { x: 0.08, y: 0.52, w: 0.72, h: 0.1 }),
        cta(canvas, theme, "Read the update", { x: 0.08, y: 0.69, w: 0.45, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.87, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "post-figure",
    name: "Figure card",
    hint: "One large figure with its label and what it means",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Add your real figure", { x: 0.08, y: 0.15, w: 0.7, h: 0.045 }),
        heading(
          canvas,
          theme,
          "00",
          { x: 0.06, y: 0.22, w: 0.6, h: 0.24 },
          0.2,
          { letterSpacing: Math.round(canvas.width * -0.006), color: theme.accent },
          "pop",
        ),
        line(canvas, { x: 0.08, y: 0.52, w: 0.5, h: 0.004 }, theme.ink),
        body(canvas, theme, "Say what the number counts, over what period, and where it came from.", {
          x: 0.08,
          y: 0.57,
          w: 0.74,
          h: 0.13,
        }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.82, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "post-list",
    name: "Numbered list",
    hint: "A title and four short, separately readable lines",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        heading(canvas, theme, "Four things to get right", { x: 0.08, y: 0.11, w: 0.84, h: 0.12 }, 0.072),
        ...[0, 1, 2, 3].flatMap((index) => {
          const y = 0.32 + index * 0.135;
          return [
            text(
              canvas,
              `0${index + 1}`,
              { x: 0.08, y, w: 0.1, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.026),
                fontWeight: 600,
                color: theme.accent,
              },
            ),
            body(canvas, theme, PLACEHOLDER_LINES[index], { x: 0.2, y: y - 0.005, w: 0.72, h: 0.09 }, 0.036, {
              color: theme.ink,
              fontWeight: 500,
            }),
            line(canvas, { x: 0.08, y: y + 0.095, w: 0.84, h: 0.004 }, theme.panel),
          ];
        }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.89, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "post-minimal",
    name: "Minimal statement",
    hint: "One sentence, centred, nothing else competing",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        heading(
          canvas,
          theme,
          "Say the one thing you want repeated.",
          { x: 0.12, y: 0.3, w: 0.76, h: 0.26 },
          0.098,
          { align: "center", lineHeight: 1.1 },
          "blur-in",
        ),
        body(canvas, theme, "A quieter second line, if it earns its place.", { x: 0.12, y: 0.61, w: 0.76, h: 0.06 }, 0.03, {
          align: "center",
        }),
        brandMark(canvas, theme, brand, { x: 0.2, y: 0.85, w: 0.6, h: 0.045 }, "center"),
      ]),
  },
  {
    id: "post-split",
    name: "Split panel",
    hint: "Colour block on the left, the argument on the right",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) => {
      const panelTheme = theme.dark ? theme.panel : theme.accent;
      const onPanel = theme.dark ? theme.onPanel : theme.onAccent;
      return document(canvas, theme, [
        panel(canvas, { x: 0, y: 0, w: 0.44, h: 1 }, panelTheme),
        stamp(canvas, theme, "The idea", { x: 0.06, y: 0.1, w: 0.32, h: 0.04 }, onPanel),
        heading(canvas, theme, "Lead with the argument, not the introduction.", { x: 0.06, y: 0.28, w: 0.33, h: 0.42 }, 0.056, {
          color: onPanel,
          lineHeight: 1.08,
        }),
        body(canvas, theme, "Use the right side for the detail that supports it — a short paragraph, at most four lines.", {
          x: 0.52,
          y: 0.24,
          w: 0.4,
          h: 0.3,
        }, 0.032),
        cta(canvas, theme, "Read more", { x: 0.52, y: 0.63, w: 0.34, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.52, y: 0.87, w: 0.38, h: 0.045 }),
      ]);
    },
  },
  {
    id: "post-frame",
    name: "Framed note",
    hint: "Thin inner frame around a centred thought",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) => {
      const inset = 0.06;
      return document(canvas, theme, [
        line(canvas, { x: inset, y: inset, w: 1 - inset * 2, h: 0.004 }, theme.ink),
        line(canvas, { x: inset, y: 1 - inset, w: 1 - inset * 2, h: 0.004 }, theme.ink),
        line(canvas, { x: inset, y: inset, w: 0.004, h: 1 - inset * 2 }, theme.ink),
        line(canvas, { x: 1 - inset, y: inset, w: 0.004, h: 1 - inset * 2 }, theme.ink),
        stamp(canvas, theme, "A note", { x: 0.12, y: 0.16, w: 0.5, h: 0.04 }, theme.soft),
        heading(canvas, theme, "Short, specific, and said once.", { x: 0.14, y: 0.3, w: 0.72, h: 0.2 }, 0.08, {
          align: "center",
        }),
        body(canvas, theme, "The supporting line lives here.", { x: 0.2, y: 0.53, w: 0.6, h: 0.06 }, 0.028, {
          align: "center",
        }),
        brandMark(canvas, theme, brand, { x: 0.3, y: 0.72, w: 0.4, h: 0.04 }, "center"),
      ]);
    },
  },
  {
    id: "post-grid",
    name: "Four tiles",
    hint: "A 2×2 grid for four ideas that belong together",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) => {
      const tiles = [
        { x: 0.08, y: 0.28 },
        { x: 0.54, y: 0.28 },
        { x: 0.08, y: 0.58 },
        { x: 0.54, y: 0.58 },
      ];
      return document(canvas, theme, [
        heading(canvas, theme, "Four ideas, one frame", { x: 0.08, y: 0.11, w: 0.84, h: 0.11 }, 0.064),
        ...tiles.flatMap((tile, index) => [
          panel(canvas, { x: tile.x, y: tile.y, w: 0.38, h: 0.26 }, theme.panel, 0.02),
          text(
            canvas,
            `0${index + 1}`,
            { x: tile.x + 0.03, y: tile.y + 0.03, w: 0.12, h: 0.045 },
            {
              fontFamily: "sans",
              fontSize: Math.round(canvas.width * 0.024),
              fontWeight: 600,
              color: theme.accent,
            },
          ),
          body(canvas, theme, PLACEHOLDER_SHORT[index], { x: tile.x + 0.03, y: tile.y + 0.12, w: 0.32, h: 0.1 }, 0.03, {
            color: theme.onPanel,
            fontWeight: 500,
          }),
        ]),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.9, w: 0.6, h: 0.04 }),
      ]);
    },
  },
  {
    id: "post-badge",
    name: "Corner badge",
    hint: "A round badge for the label, the headline below it",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        dot(canvas, { x: 0.66, y: 0.08, w: 0.26, h: 0.155 }, theme.accent),
        text(
          canvas,
          "New",
          { x: 0.68, y: 0.13, w: 0.22, h: 0.06 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.026),
            fontWeight: 600,
            align: "center",
            uppercase: true,
            letterSpacing: 1.4,
            color: theme.onAccent,
          },
          "pop",
        ),
        heading(canvas, theme, "The launch, without the fanfare.", { x: 0.08, y: 0.33, w: 0.84, h: 0.26 }, 0.088),
        body(canvas, theme, "What it is, who it is for, and what to do next.", { x: 0.08, y: 0.61, w: 0.72, h: 0.1 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.87, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "post-note",
    name: "Paper note",
    hint: "A card on the canvas, signed like a note",
    category: "Posts",
    themes: FOUR,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        panel(canvas, { x: 0.06, y: 0.12, w: 0.88, h: 0.66 }, theme.panel, 0.015),
        stamp(canvas, theme, "A short note", { x: 0.11, y: 0.18, w: 0.5, h: 0.04 }, theme.accent),
        heading(canvas, theme, "Write it the way you would say it.", { x: 0.11, y: 0.24, w: 0.78, h: 0.18 }, 0.062, {
          color: theme.onPanel,
        }),
        body(canvas, theme, "Two lines of context, then stop. The empty space is doing work.", {
          x: 0.11,
          y: 0.45,
          w: 0.72,
          h: 0.1,
        }, 0.03, { color: theme.onPanel }),
        line(canvas, { x: 0.11, y: 0.6, w: 0.4, h: 0.004 }, theme.accent),
        brandMark(canvas, theme, brand, { x: 0.11, y: 0.64, w: 0.5, h: 0.04 }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.86, w: 0.6, h: 0.04 }),
      ]),
  },
];

const CAROUSEL_POINTS = [
  {
    title: "Make the first point the one people repeat.",
    body: "Two or three lines of explanation. Anything longer belongs on the next slide.",
  },
  {
    title: "The second point earns the swipe.",
    body: "One idea per slide, in the order you would say them out loud.",
  },
  {
    title: "The third is the one they save.",
    body: "Give the reader something they can use before the last slide asks for anything.",
  },
];

const PLACEHOLDER_LINES = [
  "Name the first idea in one line.",
  "Then the second, the same length.",
  "Keep every line readable on its own.",
  "End with the line people can act on.",
];

const PLACEHOLDER_SHORT = [
  "One clear idea.",
  "A second idea.",
  "The evidence for it.",
  "What to do next.",
];

/* ------------------------------------------------------------------ *
 * Carousel — 5 families × 5 themes = 25
 * ------------------------------------------------------------------ */

const CAROUSEL_FAMILIES: ImageFamily[] = [
  {
    id: "car-cover",
    name: "Carousel cover",
    hint: "The hook slide: big promise, a swipe cue",
    category: "Carousel",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Swipe for more", { x: 0.08, y: 0.1, w: 0.6, h: 0.045 }),
        heading(canvas, theme, "A promise worth five slides.", { x: 0.08, y: 0.25, w: 0.84, h: 0.34 }, 0.098, {}, "kinetic"),
        body(canvas, theme, "Say what the reader gets by the last slide.", { x: 0.08, y: 0.63, w: 0.7, h: 0.08 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "car-point",
    name: "Carousel point",
    hint: "One numbered point per slide, counter at the foot",
    category: "Carousel",
    themes: FIVE,
    build: ({ canvas, theme, brand, beat = 0 }) =>
      document(canvas, theme, [
        // Points occupy slides 2–4 of the deck, so the number on the slide is
        // its position in the set, not its index among the points.
        text(
          canvas,
          `0${beat + 2}`,
          { x: 0.08, y: 0.1, w: 0.18, h: 0.075 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.034),
            fontWeight: 600,
            color: theme.accent,
            letterSpacing: 1.2,
          },
          "pop",
        ),
        heading(canvas, theme, CAROUSEL_POINTS[beat].title, { x: 0.08, y: 0.23, w: 0.84, h: 0.28 }, 0.082),
        body(canvas, theme, CAROUSEL_POINTS[beat].body, {
          x: 0.08,
          y: 0.55,
          w: 0.78,
          h: 0.14,
        }),
        line(canvas, { x: 0.08, y: 0.8, w: 0.84, h: 0.004 }, theme.panel),
        text(
          canvas,
          `0${beat + 2} / 05`,
          { x: 0.08, y: 0.84, w: 0.3, h: 0.045 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.024),
            fontWeight: 500,
            color: theme.soft,
            letterSpacing: 1.2,
          },
        ),
        brandMark(canvas, theme, brand, { x: 0.58, y: 0.84, w: 0.34, h: 0.045 }, "right"),
      ]),
  },
  {
    id: "car-quote",
    name: "Carousel quote",
    hint: "A single quote slide that breaks up the teaching",
    category: "Carousel",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        text(
          canvas,
          "“",
          { x: 0.06, y: 0.08, w: 0.2, h: 0.16 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.2),
            fontWeight: 500,
            color: theme.accent,
            lineHeight: 0.8,
          },
          "pop",
        ),
        heading(canvas, theme, "Use a sentence a customer actually said.", { x: 0.08, y: 0.26, w: 0.84, h: 0.3 }, 0.076, {
          lineHeight: 1.12,
        }),
        body(canvas, theme, "Name · Role, with their permission.", { x: 0.08, y: 0.6, w: 0.7, h: 0.06 }, 0.028, {
          color: theme.ink,
          fontWeight: 500,
        }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "car-list",
    name: "Carousel list",
    hint: "A recap slide: four points, numbered",
    category: "Carousel",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Recap", { x: 0.08, y: 0.1, w: 0.4, h: 0.045 }),
        heading(canvas, theme, "Everything, on one slide", { x: 0.08, y: 0.17, w: 0.84, h: 0.1 }, 0.06),
        ...[0, 1, 2, 3].flatMap((index) => {
          const y = 0.34 + index * 0.13;
          return [
            dot(canvas, { x: 0.08, y: y + 0.012, w: 0.022, h: 0.022 }, theme.accent),
            body(canvas, theme, PLACEHOLDER_LINES[index], { x: 0.14, y: y - 0.005, w: 0.78, h: 0.08 }, 0.032, {
              color: theme.ink,
              fontWeight: 500,
            }),
          ];
        }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.88, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "car-cta",
    name: "Carousel close",
    hint: "The last slide: the ask, once",
    category: "Carousel",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        heading(canvas, theme, "One thing to do next.", { x: 0.08, y: 0.26, w: 0.84, h: 0.26 }, 0.092),
        body(canvas, theme, "Restate the benefit in the reader's words, then stop.", { x: 0.08, y: 0.55, w: 0.72, h: 0.09 }),
        cta(canvas, theme, "Save this slide", { x: 0.08, y: 0.69, w: 0.5, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.87, w: 0.7, h: 0.045 }),
      ]),
  },
];

/* ------------------------------------------------------------------ *
 * Stories — 5 families × 5 themes = 25
 *
 * Story layouts keep their content inside the safe area: nothing important
 * sits in the top 10% or the bottom 12% where the platform chrome lives.
 * ------------------------------------------------------------------ */

const STORY_FAMILIES: ImageFamily[] = [
  {
    id: "story-promo",
    name: "Story promo",
    hint: "Eyebrow, one big line, a tap target",
    category: "Stories",
    themes: ["ink", "cream", "slate", "clay", "sage"],
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Today only", { x: 0.1, y: 0.15, w: 0.6, h: 0.04 }),
        heading(canvas, theme, "The offer, in one line.", { x: 0.1, y: 0.25, w: 0.8, h: 0.28 }, 0.088),
        body(canvas, theme, "What is included, plainly. No fine print you would not say out loud.", {
          x: 0.1,
          y: 0.56,
          w: 0.72,
          h: 0.1,
        }),
        cta(canvas, theme, "Tap to see it", { x: 0.1, y: 0.7, w: 0.55, h: 0.07 }),
        brandMark(canvas, theme, brand, { x: 0.1, y: 0.86, w: 0.5, h: 0.035 }),
      ]),
  },
  {
    id: "story-poll",
    name: "Story question",
    hint: "One question and two tap options",
    category: "Stories",
    themes: ["cream", "ink", "sage", "clay", "slate"],
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Help us decide", { x: 0.1, y: 0.17, w: 0.8, h: 0.04 }, theme.accent, "center"),
        heading(canvas, theme, "Which one should we make next?", { x: 0.1, y: 0.31, w: 0.8, h: 0.2 }, 0.072, {
          align: "center",
        }),
        panel(canvas, { x: 0.12, y: 0.55, w: 0.76, h: 0.08 }, theme.panel, 0.04),
        text(
          canvas,
          "The first option",
          { x: 0.12, y: 0.55, w: 0.76, h: 0.08 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.032),
            fontWeight: 600,
            align: "center",
            color: theme.onPanel,
          },
        ),
        panel(canvas, { x: 0.12, y: 0.66, w: 0.76, h: 0.08 }, theme.panel, 0.04),
        text(
          canvas,
          "The second option",
          { x: 0.12, y: 0.66, w: 0.76, h: 0.08 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.032),
            fontWeight: 600,
            align: "center",
            color: theme.onPanel,
          },
        ),
        brandMark(canvas, theme, brand, { x: 0.25, y: 0.86, w: 0.5, h: 0.035 }, "center"),
      ]),
  },
  {
    id: "story-countdown",
    name: "Story countdown",
    hint: "A big number with the reason behind it",
    category: "Stories",
    themes: ["ink", "clay", "sage", "slate", "cream"],
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Counting down", { x: 0.1, y: 0.16, w: 0.8, h: 0.04 }, theme.accent, "center"),
        heading(
          canvas,
          theme,
          "03",
          { x: 0.1, y: 0.27, w: 0.8, h: 0.2 },
          0.22,
          { align: "center", color: theme.accent, letterSpacing: Math.round(canvas.width * -0.005) },
          "pop",
        ),
        body(canvas, theme, "Add what the number counts — days left, seats, or editions.", {
          x: 0.1,
          y: 0.5,
          w: 0.8,
          h: 0.06,
        }, 0.03, { align: "center" }),
        cta(canvas, theme, "Set a reminder", { x: 0.2, y: 0.68, w: 0.6, h: 0.07 }),
        brandMark(canvas, theme, brand, { x: 0.25, y: 0.86, w: 0.5, h: 0.035 }, "center"),
      ]),
  },
  {
    id: "story-link",
    name: "Story link",
    hint: "A headline with a link bar pinned below it",
    category: "Stories",
    themes: ["cream", "ink", "slate", "sage", "clay"],
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "New on the site", { x: 0.1, y: 0.16, w: 0.6, h: 0.04 }),
        heading(canvas, theme, "Read the whole thing.", { x: 0.1, y: 0.26, w: 0.8, h: 0.26 }, 0.086),
        body(canvas, theme, "One line on why it is worth the tap.", { x: 0.1, y: 0.54, w: 0.72, h: 0.07 }),
        panel(canvas, { x: 0.1, y: 0.7, w: 0.8, h: 0.085 }, theme.ink, 0.05),
        text(
          canvas,
          "Link in bio",
          { x: 0.1, y: 0.7, w: 0.8, h: 0.085 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.03),
            fontWeight: 600,
            align: "center",
            color: theme.bg,
          },
          "slide-left",
        ),
        brandMark(canvas, theme, brand, { x: 0.1, y: 0.86, w: 0.5, h: 0.035 }),
      ]),
  },
  {
    id: "story-behind",
    name: "Story behind the scenes",
    hint: "Three moments from one working day",
    category: "Stories",
    themes: ["sage", "cream", "clay", "ink", "slate"],
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Behind the scenes", { x: 0.1, y: 0.15, w: 0.7, h: 0.04 }),
        heading(canvas, theme, "What today actually looked like", { x: 0.1, y: 0.22, w: 0.8, h: 0.16 }, 0.064),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.44 + index * 0.13;
          return [
            dot(canvas, { x: 0.1, y: y + 0.01, w: 0.024, h: 0.024 }, theme.accent),
            body(canvas, theme, PLACEHOLDER_MOMENTS[index], { x: 0.16, y: y - 0.008, w: 0.74, h: 0.09 }, 0.031, {
              color: theme.ink,
            }),
          ];
        }),
        brandMark(canvas, theme, brand, { x: 0.1, y: 0.86, w: 0.5, h: 0.035 }),
      ]),
  },
];

const PLACEHOLDER_MOMENTS = [
  "What happened first, in plain words.",
  "The part that did not go to plan.",
  "What you are doing about it.",
];

/* ------------------------------------------------------------------ *
 * Image ads — 10 families × 5 themes = 50
 * ------------------------------------------------------------------ */

const AD_FAMILIES: ImageFamily[] = [
  {
    id: "ad-stack",
    name: "Offer stack",
    hint: "A named offer, what is included, one action",
    category: "Image ads",
    objective: "Sales",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "The offer", { x: 0.08, y: 0.1, w: 0.6, h: 0.045 }),
        heading(canvas, theme, "The offer, in one line.", { x: 0.08, y: 0.2, w: 0.84, h: 0.24 }, 0.092),
        rule(canvas, 0.5, 0.2, theme.ink),
        body(canvas, theme, "What is included, what it costs, and what happens after the tap.", {
          x: 0.08,
          y: 0.54,
          w: 0.74,
          h: 0.12,
        }),
        cta(canvas, theme, "Get the offer", { x: 0.08, y: 0.72, w: 0.52, h: 0.08 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.88, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "ad-flood",
    name: "Bold claim",
    hint: "One sentence on a full colour field",
    category: "Image ads",
    objective: "Awareness",
    themes: FIVE,
    build: ({ canvas, theme, brand }) => {
      const base = { ...theme, bg: theme.accent, ink: theme.onAccent, soft: theme.onAccent };
      return {
        kind: "image",
        version: 1,
        canvas: { ...canvas, background: theme.accent },
        elements: [
          heading(canvas, base, "One sentence that changes the decision.", { x: 0.07, y: 0.24, w: 0.86, h: 0.34 }, 0.1, {
            lineHeight: 1.02,
          }, "kinetic"),
          text(
            canvas,
            "Learn more",
            { x: 0.07, y: 0.68, w: 0.44, h: 0.08 },
            {
              fontFamily: "sans",
              fontSize: Math.round(canvas.width * 0.032),
              fontWeight: 600,
              align: "center",
              background: theme.bg,
              color: theme.ink,
              padding: Math.round(canvas.width * 0.022),
            },
            "pop",
          ),
          brandMark(canvas, base, brand, { x: 0.07, y: 0.9, w: 0.6, h: 0.045 }),
        ],
      };
    },
  },
  {
    id: "ad-rows",
    name: "Reason rows",
    hint: "Three reasons, each with its own rule",
    category: "Image ads",
    objective: "Consideration",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Why it works", { x: 0.08, y: 0.09, w: 0.6, h: 0.045 }),
        heading(canvas, theme, "Three reasons it works", { x: 0.08, y: 0.17, w: 0.84, h: 0.13 }, 0.07),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.36 + index * 0.17;
          return [
            text(
              canvas,
              `0${index + 1}`,
              { x: 0.08, y, w: 0.09, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.026),
                fontWeight: 600,
                color: theme.accent,
              },
            ),
            heading(canvas, theme, PLACEHOLDER_REASONS[index], { x: 0.2, y: y - 0.01, w: 0.72, h: 0.06 }, 0.038, {
              fontWeight: 600,
            }),
            body(canvas, theme, "The evidence for that reason, in one line.", { x: 0.2, y: y + 0.055, w: 0.7, h: 0.05 }, 0.026),
            line(canvas, { x: 0.08, y: y + 0.12, w: 0.84, h: 0.004 }, theme.panel),
          ];
        }),
        cta(canvas, theme, "See how it works", { x: 0.08, y: 0.87, w: 0.46, h: 0.07 }),
        brandMark(canvas, theme, brand, { x: 0.6, y: 0.89, w: 0.32, h: 0.04 }, "right"),
      ]),
  },
  {
    id: "ad-proof",
    name: "Proof figure",
    hint: "A figure, a rating, and a real review line",
    category: "Image ads",
    objective: "Retention",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        heading(
          canvas,
          theme,
          "00",
          { x: 0.08, y: 0.1, w: 0.5, h: 0.2 },
          0.17,
          { color: theme.accent, letterSpacing: Math.round(canvas.width * -0.005) },
          "pop",
        ),
        // A plain figure rather than star glyphs: the render font has no
        // dingbats, and a rating you can read beats one you cannot.
        text(
          canvas,
          "5 / 5",
          { x: 0.08, y: 0.31, w: 0.4, h: 0.05 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.032),
            fontWeight: 600,
            color: theme.accent,
            letterSpacing: 1.2,
          },
        ),
        heading(canvas, theme, "“Use a sentence a customer actually wrote — with their permission.”", {
          x: 0.08,
          y: 0.4,
          w: 0.84,
          h: 0.26,
        }, 0.056),
        body(canvas, theme, "Replace with your real rating and review count.", { x: 0.08, y: 0.68, w: 0.7, h: 0.06 }, 0.026),
        cta(canvas, theme, "Read the reviews", { x: 0.08, y: 0.78, w: 0.48, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.9, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "ad-quote",
    name: "Testimonial",
    hint: "Quote first, name second, ask last",
    category: "Image ads",
    objective: "Retention",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        text(
          canvas,
          "“",
          { x: 0.06, y: 0.06, w: 0.2, h: 0.16 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.22),
            fontWeight: 500,
            color: theme.accent,
            lineHeight: 0.8,
          },
          "pop",
        ),
        heading(canvas, theme, "The sentence your customer said.", { x: 0.08, y: 0.24, w: 0.84, h: 0.3 }, 0.066, {
          lineHeight: 1.12,
        }),
        text(
          canvas,
          "Name · Role, Company",
          { x: 0.08, y: 0.58, w: 0.78, h: 0.055 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.028),
            fontWeight: 600,
            color: theme.ink,
          },
        ),
        line(canvas, { x: 0.08, y: 0.68, w: 0.84, h: 0.004 }, theme.panel),
        cta(canvas, theme, "Start today", { x: 0.08, y: 0.74, w: 0.5, h: 0.08 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.9, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "ad-split",
    name: "Before and after",
    hint: "Two halves, identical framing, one claim",
    category: "Image ads",
    objective: "Consideration",
    themes: FIVE,
    build: ({ canvas, theme, brand }) => {
      const right = theme.accent;
      const onRight = theme.onAccent;
      return document(canvas, theme, [
        panel(canvas, { x: 0, y: 0, w: 0.5, h: 0.84 }, theme.panel),
        panel(canvas, { x: 0.5, y: 0, w: 0.5, h: 0.84 }, right),
        stamp(canvas, theme, "Before", { x: 0.06, y: 0.08, w: 0.36, h: 0.045 }, theme.soft),
        stamp(canvas, theme, "After", { x: 0.56, y: 0.08, w: 0.36, h: 0.045 }, onRight),
        heading(canvas, theme, "The change, side by side", { x: 0.06, y: 0.4, w: 0.4, h: 0.2 }, 0.05, {
          color: theme.ink,
          lineHeight: 1.1,
        }),
        body(canvas, theme, "Use identical framing on both sides so the comparison is honest.", {
          x: 0.56,
          y: 0.4,
          w: 0.38,
          h: 0.18,
        }, 0.028, { color: onRight }),
        cta(canvas, theme, "See the process", { x: 0.06, y: 0.88, w: 0.44, h: 0.075 }, "ink"),
        brandMark(canvas, theme, brand, { x: 0.58, y: 0.9, w: 0.36, h: 0.04 }, "right"),
      ]);
    },
  },
  {
    id: "ad-band",
    name: "Urgency band",
    hint: "A top strip, the reason, and the action below",
    category: "Image ads",
    objective: "Sales",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        panel(canvas, { x: 0, y: 0.1, w: 1, h: 0.085 }, theme.ink),
        text(
          canvas,
          "Ends Friday",
          { x: 0.08, y: 0.1, w: 0.84, h: 0.085 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.028),
            fontWeight: 600,
            align: "center",
            uppercase: true,
            letterSpacing: 2,
            color: theme.bg,
          },
          "fade",
        ),
        heading(canvas, theme, "The reason to act now.", { x: 0.08, y: 0.28, w: 0.84, h: 0.24 }, 0.094),
        body(canvas, theme, "Keep the deadline real, and say what happens when it passes.", {
          x: 0.08,
          y: 0.56,
          w: 0.74,
          h: 0.1,
        }),
        cta(canvas, theme, "See the offer", { x: 0.08, y: 0.71, w: 0.5, h: 0.08 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.9, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "ad-product",
    name: "Product card",
    hint: "A frame for the product, the name, the price",
    category: "Image ads",
    objective: "Sales",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        panel(canvas, { x: 0.08, y: 0.11, w: 0.84, h: 0.42 }, theme.panel, 0.02),
        text(
          canvas,
          "Drop the product photo here",
          { x: 0.16, y: 0.29, w: 0.68, h: 0.06 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.026),
            align: "center",
            color: theme.onPanel,
          },
        ),
        heading(canvas, theme, "The product name", { x: 0.08, y: 0.59, w: 0.6, h: 0.07 }, 0.05),
        text(
          canvas,
          "Price",
          { x: 0.08, y: 0.68, w: 0.3, h: 0.055 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.03),
            fontWeight: 600,
            color: theme.ink,
          },
        ),
        cta(canvas, theme, "Shop now", { x: 0.52, y: 0.665, w: 0.4, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.88, w: 0.6, h: 0.045 }),
      ]),
  },
  {
    id: "ad-compare",
    name: "Us and them",
    hint: "Two columns, the same criteria, no invented numbers",
    category: "Image ads",
    objective: "Consideration",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        heading(canvas, theme, "The same job, two ways", { x: 0.08, y: 0.1, w: 0.84, h: 0.12 }, 0.062),
        line(canvas, { x: 0.08, y: 0.26, w: 0.84, h: 0.004 }, theme.panel),
        stamp(canvas, theme, "The usual way", { x: 0.08, y: 0.3, w: 0.36, h: 0.045 }, theme.soft),
        stamp(canvas, theme, "With us", { x: 0.56, y: 0.3, w: 0.36, h: 0.045 }),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.4 + index * 0.14;
          return [
            body(canvas, theme, PLACEHOLDER_COMPARE[index], { x: 0.08, y, w: 0.38, h: 0.09 }, 0.028),
            body(canvas, theme, PLACEHOLDER_COMPARE[index], { x: 0.56, y, w: 0.38, h: 0.09 }, 0.028, {
              color: theme.ink,
            }),
            line(canvas, { x: 0.08, y: y + 0.11, w: 0.84, h: 0.004 }, theme.panel),
          ];
        }),
        cta(canvas, theme, "Compare properly", { x: 0.08, y: 0.84, w: 0.5, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.6, y: 0.86, w: 0.32, h: 0.04 }, "right"),
      ]),
  },
  {
    id: "ad-poster",
    name: "Poster",
    hint: "Giant type, corner marks, nothing else",
    category: "Image ads",
    objective: "Awareness",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        heading(canvas, theme, "Say it\nlike a poster.", { x: 0.07, y: 0.2, w: 0.86, h: 0.44 }, 0.13, {
          lineHeight: 0.94,
          letterSpacing: Math.round(canvas.width * -0.004),
        }, "blur-in"),
        stamp(canvas, theme, "One idea per frame", { x: 0.07, y: 0.7, w: 0.7, h: 0.04 }, theme.soft),
        line(canvas, { x: 0.07, y: 0.78, w: 0.86, h: 0.004 }, theme.ink),
        brandMark(canvas, theme, brand, { x: 0.07, y: 0.83, w: 0.6, h: 0.045 }),
      ]),
  },
];

const PLACEHOLDER_REASONS = [
  "The first reason",
  "The second reason",
  "The third reason",
];

const PLACEHOLDER_COMPARE = [
  "The effort it takes",
  "The time it saves",
  "The support you get",
];

/* ------------------------------------------------------------------ *
 * Product — 5 families × 5 themes = 25
 * ------------------------------------------------------------------ */

const PRODUCT_FAMILIES: ImageFamily[] = [
  {
    id: "prod-spotlight",
    name: "Product spotlight",
    hint: "A large product frame with name and price",
    category: "Product",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "This week", { x: 0.08, y: 0.1, w: 0.5, h: 0.045 }),
        panel(canvas, { x: 0.08, y: 0.17, w: 0.84, h: 0.38 }, theme.panel, 0.02),
        text(
          canvas,
          "Product photo",
          { x: 0.16, y: 0.33, w: 0.68, h: 0.055 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.026),
            align: "center",
            color: theme.onPanel,
          },
        ),
        heading(canvas, theme, "The product name", { x: 0.08, y: 0.6, w: 0.7, h: 0.07 }, 0.05),
        body(canvas, theme, "One line on what it is for and who it suits.", { x: 0.08, y: 0.68, w: 0.7, h: 0.06 }, 0.026),
        cta(canvas, theme, "Shop the range", { x: 0.08, y: 0.79, w: 0.46, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.9, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "prod-price",
    name: "Price card",
    hint: "The price, then exactly what it includes",
    category: "Product",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Pricing", { x: 0.08, y: 0.1, w: 0.4, h: 0.045 }),
        heading(
          canvas,
          theme,
          "00",
          { x: 0.06, y: 0.18, w: 0.55, h: 0.22 },
          0.19,
          { color: theme.ink, letterSpacing: Math.round(canvas.width * -0.005) },
          "pop",
        ),
        body(canvas, theme, "per month · billed how, cancel when", { x: 0.08, y: 0.41, w: 0.7, h: 0.05 }, 0.026),
        line(canvas, { x: 0.08, y: 0.5, w: 0.84, h: 0.004 }, theme.panel),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.55 + index * 0.075;
          return [
            dot(canvas, { x: 0.08, y: y + 0.012, w: 0.022, h: 0.022 }, theme.accent),
            body(canvas, theme, PLACEHOLDER_INCLUDED[index], { x: 0.14, y: y - 0.005, w: 0.74, h: 0.055 }, 0.028, {
              color: theme.ink,
            }),
          ];
        }),
        cta(canvas, theme, "Start the plan", { x: 0.08, y: 0.79, w: 0.48, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.9, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "prod-new",
    name: "New arrival",
    hint: "A launch label over a single product shot",
    category: "Product",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        cta(canvas, theme, "New", { x: 0.08, y: 0.09, w: 0.2, h: 0.055 }),
        heading(canvas, theme, "Just arrived", { x: 0.08, y: 0.19, w: 0.8, h: 0.12 }, 0.078),
        panel(canvas, { x: 0.24, y: 0.34, w: 0.52, h: 0.36 }, theme.panel, 0.02),
        text(
          canvas,
          "Product photo",
          { x: 0.3, y: 0.5, w: 0.4, h: 0.05 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.024),
            align: "center",
            color: theme.onPanel,
          },
        ),
        body(canvas, theme, "Two short lines on what makes it different.", { x: 0.24, y: 0.74, w: 0.52, h: 0.07 }, 0.026, {
          align: "center",
        }),
        brandMark(canvas, theme, brand, { x: 0.25, y: 0.88, w: 0.5, h: 0.04 }, "center"),
      ]),
  },
  {
    id: "prod-bundle",
    name: "Bundle list",
    hint: "Three items, the total, then the ask",
    category: "Product",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "The bundle", { x: 0.08, y: 0.1, w: 0.5, h: 0.045 }),
        heading(canvas, theme, "Everything in one box", { x: 0.08, y: 0.18, w: 0.84, h: 0.12 }, 0.066),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.36 + index * 0.13;
          return [
            body(canvas, theme, PLACEHOLDER_ITEMS[index], { x: 0.08, y, w: 0.6, h: 0.06 }, 0.03, {
              color: theme.ink,
              fontWeight: 500,
            }),
            text(
              canvas,
              "Price",
              { x: 0.72, y, w: 0.2, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.026),
                align: "right",
                color: theme.soft,
              },
            ),
            line(canvas, { x: 0.08, y: y + 0.09, w: 0.84, h: 0.004 }, theme.panel),
          ];
        }),
        body(canvas, theme, "Total", { x: 0.08, y: 0.76, w: 0.3, h: 0.05 }, 0.028, {
          color: theme.soft,
          fontWeight: 600,
        }),
        cta(canvas, theme, "Add the bundle", { x: 0.5, y: 0.745, w: 0.42, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.88, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "prod-feature",
    name: "Feature callouts",
    hint: "Product on the left, three callouts on the right",
    category: "Product",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        panel(canvas, { x: 0.06, y: 0.12, w: 0.44, h: 0.6 }, theme.panel, 0.02),
        text(
          canvas,
          "Product photo",
          { x: 0.1, y: 0.39, w: 0.36, h: 0.05 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.022),
            align: "center",
            color: theme.onPanel,
          },
        ),
        heading(canvas, theme, "What it does", { x: 0.56, y: 0.13, w: 0.38, h: 0.1 }, 0.05),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.28 + index * 0.15;
          return [
            line(canvas, { x: 0.56, y, w: 0.36, h: 0.004 }, theme.panel),
            body(canvas, theme, PLACEHOLDER_FEATURES[index], { x: 0.56, y: y + 0.03, w: 0.36, h: 0.1 }, 0.028, {
              color: theme.ink,
            }),
          ];
        }),
        cta(canvas, theme, "See the details", { x: 0.56, y: 0.76, w: 0.38, h: 0.075 }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.88, w: 0.6, h: 0.04 }),
      ]),
  },
];

const PLACEHOLDER_INCLUDED = [
  "What the first tier includes.",
  "What the second includes.",
  "What support looks like.",
];

const PLACEHOLDER_ITEMS = ["The first item", "The second item", "The third item"];

const PLACEHOLDER_FEATURES = [
  "The first benefit, said plainly.",
  "The second, with its proof.",
  "The third, and who it suits.",
];

/* ------------------------------------------------------------------ *
 * Seasonal — 4 families × 5 themes = 20
 * ------------------------------------------------------------------ */

const SEASONAL_FAMILIES: ImageFamily[] = [
  {
    id: "season-greeting",
    name: "Season's greeting",
    hint: "A greeting, a date line, the brand",
    category: "Seasonal",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "From all of us", { x: 0.08, y: 0.14, w: 0.7, h: 0.045 }, theme.accent, "center"),
        heading(canvas, theme, "Wishing you a quiet, good one.", { x: 0.1, y: 0.3, w: 0.8, h: 0.24 }, 0.088, {
          align: "center",
          lineHeight: 1.1,
        }),
        body(canvas, theme, "Closed from the 24th, back on the 2nd.", { x: 0.18, y: 0.58, w: 0.64, h: 0.06 }, 0.028, {
          align: "center",
        }),
        line(canvas, { x: 0.42, y: 0.7, w: 0.16, h: 0.004 }, theme.accent),
        brandMark(canvas, theme, brand, { x: 0.28, y: 0.76, w: 0.44, h: 0.04 }, "center"),
      ]),
  },
  {
    id: "season-sale",
    name: "Seasonal sale",
    hint: "A band, the offer, and one action",
    category: "Seasonal",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        panel(canvas, { x: 0, y: 0.08, w: 1, h: 0.09 }, theme.accent),
        text(
          canvas,
          "The seasonal edit",
          { x: 0.08, y: 0.08, w: 0.84, h: 0.09 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.028),
            fontWeight: 600,
            align: "center",
            uppercase: true,
            letterSpacing: 2,
            color: theme.onAccent,
          },
          "fade",
        ),
        heading(canvas, theme, "A short reason to buy now.", { x: 0.08, y: 0.27, w: 0.84, h: 0.24 }, 0.092),
        body(canvas, theme, "What is included and when it ends — the true version.", {
          x: 0.08,
          y: 0.55,
          w: 0.74,
          h: 0.1,
        }),
        cta(canvas, theme, "Shop the edit", { x: 0.08, y: 0.7, w: 0.48, h: 0.08 }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.89, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "season-hours",
    name: "Holiday hours",
    hint: "Opening times, set as a small table",
    category: "Seasonal",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Holiday hours", { x: 0.08, y: 0.12, w: 0.6, h: 0.045 }),
        heading(canvas, theme, "When we are open", { x: 0.08, y: 0.2, w: 0.84, h: 0.12 }, 0.07),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.4 + index * 0.12;
          return [
            body(canvas, theme, PLACEHOLDER_DAYS[index], { x: 0.08, y, w: 0.4, h: 0.06 }, 0.03, {
              color: theme.ink,
              fontWeight: 500,
            }),
            body(canvas, theme, "00:00 – 00:00", { x: 0.54, y, w: 0.38, h: 0.06 }, 0.03, {
              align: "right",
            }),
            line(canvas, { x: 0.08, y: y + 0.085, w: 0.84, h: 0.004 }, theme.panel),
          ];
        }),
        body(canvas, theme, "Add the exception here — the day the times change.", {
          x: 0.08,
          y: 0.76,
          w: 0.74,
          h: 0.06,
        }, 0.024),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.88, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "season-recap",
    name: "Year in review",
    hint: "Three honest lines about the year",
    category: "Seasonal",
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Year in review", { x: 0.08, y: 0.11, w: 0.6, h: 0.045 }),
        heading(canvas, theme, "What this year taught us", { x: 0.08, y: 0.19, w: 0.84, h: 0.16 }, 0.074),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.42 + index * 0.13;
          return [
            text(
              canvas,
              `0${index + 1}`,
              { x: 0.08, y, w: 0.09, h: 0.05 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.025),
                fontWeight: 600,
                color: theme.accent,
              },
            ),
            body(canvas, theme, PLACEHOLDER_YEAR[index], { x: 0.2, y: y - 0.008, w: 0.72, h: 0.09 }, 0.03, {
              color: theme.ink,
            }),
          ];
        }),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.87, w: 0.6, h: 0.04 }),
      ]),
  },
];

const PLACEHOLDER_DAYS = ["Monday to Thursday", "Friday", "Weekend"];

const PLACEHOLDER_YEAR = [
  "The thing that worked.",
  "The thing that did not.",
  "What changes next year.",
];

/* ------------------------------------------------------------------ *
 * Premium ads — 4 families × 6 themes = 24
 *
 * The editorial system, pointed at a decision: the same masthead rule and
 * hairlines as the premium posts, with the offer and the ask carrying the
 * page instead of the argument.
 * ------------------------------------------------------------------ */

const PREMIUM_AD_FAMILIES: ImageFamily[] = [
  {
    id: "pad-offer",
    name: "Editorial offer",
    hint: "Masthead, the offer, the detail rule, one ask",
    category: "Image ads",
    objective: "Sales",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.07, w: 0.88, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "The offer", { x: 0.06, y: 0.09, w: 0.5, h: 0.032 }),
        body(canvas, theme, "01", { x: 0.7, y: 0.09, w: 0.24, h: 0.032 }, 0.024, { align: "right" }),
        heading(canvas, theme, "The offer, in one line.", { x: 0.06, y: 0.2, w: 0.88, h: 0.26 }, 0.094),
        body(canvas, theme, "What is included, stated plainly — no fine print you would not say out loud.", {
          x: 0.06,
          y: 0.5,
          w: 0.62,
          h: 0.12,
        }, 0.03),
        line(canvas, { x: 0.06, y: 0.66, w: 0.88, h: 0.004 }, theme.panel),
        stamp(canvas, theme, "What happens after the tap", { x: 0.06, y: 0.69, w: 0.7, h: 0.03 }, theme.soft),
        cta(canvas, theme, "Get the offer", { x: 0.06, y: 0.75, w: 0.5, h: 0.07 }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.88, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pad-claim",
    name: "Editorial claim",
    hint: "One claim on a full-width accent band",
    category: "Image ads",
    objective: "Awareness",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) => {
      const onAccent = { ...theme, ink: theme.onAccent, soft: theme.onAccent };
      return document(canvas, theme, [
        stamp(canvas, theme, "One line, no hedging", { x: 0.06, y: 0.1, w: 0.7, h: 0.032 }),
        panel(canvas, { x: 0, y: 0.26, w: 1, h: 0.4 }, theme.accent),
        heading(canvas, onAccent, "The claim worth making.", { x: 0.08, y: 0.32, w: 0.84, h: 0.28 }, 0.098, {
          lineHeight: 1.02,
        }, "wipe"),
        body(canvas, theme, "Then the sentence that earns it — evidence, not adjectives.", {
          x: 0.06,
          y: 0.71,
          w: 0.7,
          h: 0.08,
        }, 0.03),
        line(canvas, { x: 0.06, y: 0.82, w: 0.88, h: 0.004 }, theme.panel),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.87, w: 0.6, h: 0.04 }),
      ]);
    },
  },
  {
    id: "pad-proof",
    name: "Editorial proof",
    hint: "A quote slide with its attribution and the ask",
    category: "Image ads",
    objective: "Consideration",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.07, w: 0.88, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "In a customer's words", { x: 0.06, y: 0.09, w: 0.7, h: 0.032 }),
        heading(canvas, theme, "Use a sentence a customer actually said.", { x: 0.06, y: 0.2, w: 0.88, h: 0.3 }, 0.078),
        line(canvas, { x: 0.06, y: 0.56, w: 0.3, h: 0.004 }, theme.accent),
        body(canvas, theme, "Name · Role, with their permission", { x: 0.06, y: 0.6, w: 0.7, h: 0.06 }, 0.028, {
          color: theme.ink,
          fontWeight: 500,
        }),
        body(canvas, theme, "One line on what the quote proves about the work.", { x: 0.06, y: 0.68, w: 0.66, h: 0.08 }, 0.03),
        cta(canvas, theme, "See the work", { x: 0.06, y: 0.78, w: 0.46, h: 0.07 }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.89, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pad-index",
    name: "Editorial index",
    hint: "Three numbered benefits, each on its own rule",
    category: "Image ads",
    objective: "Consideration",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.07, w: 0.88, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "Why it works", { x: 0.06, y: 0.09, w: 0.5, h: 0.032 }),
        heading(canvas, theme, "Three reasons, in order", { x: 0.06, y: 0.16, w: 0.88, h: 0.1 }, 0.058),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.34 + index * 0.16;
          return [
            text(
              canvas,
              `0${index + 1}`,
              { x: 0.06, y, w: 0.1, h: 0.04 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.024),
                fontWeight: 600,
                letterSpacing: 1.2,
                color: theme.accent,
              },
            ),
            body(canvas, theme, PLACEHOLDER_REASONS[index], { x: 0.18, y: y - 0.006, w: 0.7, h: 0.06 }, 0.032, {
              color: theme.ink,
              fontWeight: 500,
            }),
            body(canvas, theme, "The evidence for that reason, in one line.", { x: 0.18, y: y + 0.05, w: 0.7, h: 0.05 }, 0.026),
            line(canvas, { x: 0.06, y: y + 0.115, w: 0.88, h: 0.004 }, theme.panel),
          ];
        }),
        cta(canvas, theme, "See how it works", { x: 0.06, y: 0.84, w: 0.5, h: 0.07 }),
        brandMark(canvas, theme, brand, { x: 0.6, y: 0.86, w: 0.34, h: 0.04 }, "right"),
      ]),
  },
];

/* ------------------------------------------------------------------ *
 * Premium posts — 6 families × 5 themes = 30
 *
 * The premium set is a house style rather than a new palette: an editorial
 * grid (masthead rule, page marks, hairlines), type set large enough to read
 * on a phone, and one accent move per layout so the page still breathes.
 * ------------------------------------------------------------------ */

const PREMIUM_POST_FAMILIES: ImageFamily[] = [
  {
    id: "pr-masthead",
    name: "Masthead poster",
    hint: "Masthead rule, an oversized headline, a ruled foot",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.07, w: 0.88, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "Field notes", { x: 0.06, y: 0.09, w: 0.5, h: 0.035 }, theme.soft),
        body(canvas, theme, "01", { x: 0.74, y: 0.09, w: 0.2, h: 0.035 }, 0.024, { align: "right" }),
        heading(canvas, theme, "Set the line at the size it deserves.", { x: 0.06, y: 0.2, w: 0.88, h: 0.34 }, 0.104, {
          lineHeight: 1.04,
        }, "kinetic"),
        body(canvas, theme, "Two or three lines of the argument, set at the size you would actually read on a phone.", {
          x: 0.06,
          y: 0.59,
          w: 0.6,
          h: 0.14,
        }, 0.03),
        line(canvas, { x: 0.06, y: 0.77, w: 0.88, h: 0.004 }, theme.panel),
        stamp(canvas, theme, "Section", { x: 0.06, y: 0.8, w: 0.3, h: 0.03 }, theme.soft),
        body(canvas, theme, "page 01", { x: 0.64, y: 0.8, w: 0.3, h: 0.03 }, 0.024, { align: "right" }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.89, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pr-band",
    name: "Accent band",
    hint: "A full-width colour band holding the one line that matters",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) => {
      const onAccent = { ...theme, ink: theme.onAccent, soft: theme.onAccent };
      return document(canvas, theme, [
        stamp(canvas, theme, "The main point", { x: 0.06, y: 0.1, w: 0.6, h: 0.035 }),
        body(canvas, theme, "One sentence of setup, above the band.", { x: 0.06, y: 0.16, w: 0.62, h: 0.08 }, 0.03),
        panel(canvas, { x: 0, y: 0.3, w: 1, h: 0.34 }, theme.accent),
        heading(canvas, onAccent, "One line, carried by colour.", { x: 0.08, y: 0.35, w: 0.84, h: 0.24 }, 0.098, {
          align: "center",
          lineHeight: 1.02,
        }, "wipe"),
        body(canvas, theme, "Then the supporting sentence, below the band, in the reading voice.", {
          x: 0.06,
          y: 0.7,
          w: 0.66,
          h: 0.08,
        }, 0.03),
        line(canvas, { x: 0.06, y: 0.82, w: 0.88, h: 0.004 }, theme.panel),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.86, w: 0.6, h: 0.04 }),
      ]);
    },
  },
  {
    id: "pr-index",
    name: "Contents index",
    hint: "Numbered rows with rules — a table of contents for the idea",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Contents", { x: 0.06, y: 0.1, w: 0.4, h: 0.035 }),
        heading(canvas, theme, "Four parts, in order", { x: 0.06, y: 0.16, w: 0.88, h: 0.1 }, 0.06),
        ...[0, 1, 2, 3].flatMap((index) => {
          const y = 0.36 + index * 0.135;
          return [
            text(
              canvas,
              `0${index + 1}`,
              { x: 0.06, y, w: 0.1, h: 0.04 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.024),
                fontWeight: 600,
                letterSpacing: 1.2,
                color: theme.accent,
              },
            ),
            body(canvas, theme, PLACEHOLDER_LINES[index], { x: 0.18, y: y - 0.006, w: 0.6, h: 0.07 }, 0.032, {
              color: theme.ink,
              fontWeight: 500,
            }),
            body(canvas, theme, `${index + 1}`, { x: 0.82, y: y - 0.006, w: 0.12, h: 0.04 }, 0.026, {
              align: "right",
            }),
            line(canvas, { x: 0.06, y: y + 0.085, w: 0.88, h: 0.004 }, theme.panel),
          ];
        }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.9, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pr-cards",
    name: "Stepped cards",
    hint: "Three offset panels, the front one in the accent",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Three steps", { x: 0.06, y: 0.09, w: 0.5, h: 0.035 }),
        heading(canvas, theme, "Same idea, three moves", { x: 0.06, y: 0.15, w: 0.88, h: 0.09 }, 0.058),
        panel(canvas, { x: 0.06, y: 0.28, w: 0.8, h: 0.15 }, theme.panel, 0.02),
        stamp(canvas, theme, "First", { x: 0.1, y: 0.305, w: 0.3, h: 0.028 }, theme.accent === theme.panel ? theme.ink : theme.accent),
        body(canvas, theme, PLACEHOLDER_SHORT[0], { x: 0.1, y: 0.345, w: 0.66, h: 0.06 }, 0.03, {
          color: theme.onPanel,
          fontWeight: 500,
        }),
        panel(canvas, { x: 0.12, y: 0.44, w: 0.8, h: 0.15 }, theme.panel, 0.02),
        stamp(canvas, theme, "Second", { x: 0.16, y: 0.465, w: 0.3, h: 0.028 }, theme.accent === theme.panel ? theme.ink : theme.accent),
        body(canvas, theme, PLACEHOLDER_SHORT[1], { x: 0.16, y: 0.505, w: 0.66, h: 0.06 }, 0.03, {
          color: theme.onPanel,
          fontWeight: 500,
        }),
        panel(canvas, { x: 0.18, y: 0.6, w: 0.76, h: 0.18 }, theme.accent, 0.02),
        stamp(canvas, theme, "Third", { x: 0.22, y: 0.63, w: 0.3, h: 0.028 }, theme.onAccent),
        body(canvas, theme, PLACEHOLDER_SHORT[3], { x: 0.22, y: 0.675, w: 0.62, h: 0.06 }, 0.032, {
          color: theme.onAccent,
          fontWeight: 600,
        }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.89, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pr-brackets",
    name: "Bracket frame",
    hint: "Corner brackets around one centred statement",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) => {
      const inset = 0.06;
      const far = 1 - inset;
      const arm = 0.08;
      const weight = 0.004;
      return document(canvas, theme, [
        line(canvas, { x: inset, y: inset, w: arm, h: weight }, theme.accent),
        line(canvas, { x: inset, y: inset, w: weight, h: arm }, theme.accent),
        line(canvas, { x: far - arm, y: inset, w: arm, h: weight }, theme.accent),
        line(canvas, { x: far, y: inset, w: weight, h: arm }, theme.accent),
        line(canvas, { x: inset, y: far, w: arm, h: weight }, theme.accent),
        line(canvas, { x: inset, y: far - arm, w: weight, h: arm }, theme.accent),
        line(canvas, { x: far - arm, y: far, w: arm, h: weight }, theme.accent),
        line(canvas, { x: far, y: far - arm, w: weight, h: arm }, theme.accent),
        stamp(canvas, theme, "A note", { x: 0.24, y: 0.22, w: 0.52, h: 0.03 }, theme.soft, "center"),
        heading(canvas, theme, "Say it once, and mean it.", { x: 0.14, y: 0.33, w: 0.72, h: 0.24 }, 0.082, {
          align: "center",
          lineHeight: 1.08,
        }, "blur-in"),
        body(canvas, theme, "One supporting line, centred, no more than two lines long.", { x: 0.18, y: 0.6, w: 0.64, h: 0.07 }, 0.028, {
          align: "center",
        }),
        brandMark(canvas, theme, brand, { x: 0.25, y: 0.78, w: 0.5, h: 0.035 }, "center"),
      ]);
    },
  },
  {
    id: "pr-figures",
    name: "Figure pair",
    hint: "Two figures side by side, each with its own label",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        stamp(canvas, theme, "Replace both figures with real ones", { x: 0.06, y: 0.1, w: 0.88, h: 0.035 }),
        heading(canvas, theme, "Two numbers, one story", { x: 0.06, y: 0.17, w: 0.88, h: 0.1 }, 0.062),
        line(canvas, { x: 0.06, y: 0.32, w: 0.42, h: 0.004 }, theme.ink),
        heading(canvas, theme, "00", { x: 0.06, y: 0.36, w: 0.4, h: 0.16 }, 0.15, {
          color: theme.accent,
          letterSpacing: Math.round(canvas.width * -0.005),
        }, "pop"),
        body(canvas, theme, "What the first number counts, over what period, and where it came from.", {
          x: 0.06,
          y: 0.56,
          w: 0.38,
          h: 0.12,
        }, 0.028),
        line(canvas, { x: 0.52, y: 0.32, w: 0.42, h: 0.004 }, theme.ink),
        heading(canvas, theme, "00", { x: 0.52, y: 0.36, w: 0.4, h: 0.16 }, 0.15, {
          color: theme.accent,
          letterSpacing: Math.round(canvas.width * -0.005),
        }, "pop"),
        body(canvas, theme, "And what the second counts, stated the same way.", { x: 0.52, y: 0.56, w: 0.38, h: 0.12 }, 0.028),
        line(canvas, { x: 0.06, y: 0.74, w: 0.88, h: 0.004 }, theme.panel),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.88, w: 0.6, h: 0.04 }),
      ]),
  },
];

/* ------------------------------------------------------------------ *
 * Premium carousel — 5 families × 6 themes = 30
 *
 * The same editorial system as the premium posts, cut into a set: the cover
 * and the close carry the page marks, and every point repeats the counter so
 * a reader who lands mid-set knows where they are.
 * ------------------------------------------------------------------ */

const PREMIUM_CAROUSEL_FAMILIES: ImageFamily[] = [
  {
    id: "pcar-cover",
    name: "Premium cover",
    hint: "Masthead, a numbered promise, one swipe cue",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.08, w: 0.88, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "Swipe for the set", { x: 0.06, y: 0.1, w: 0.5, h: 0.032 }, theme.soft),
        body(canvas, theme, "01 / 05", { x: 0.7, y: 0.1, w: 0.24, h: 0.032 }, 0.024, { align: "right" }),
        heading(canvas, theme, "A promise worth five slides.", { x: 0.06, y: 0.24, w: 0.88, h: 0.34 }, 0.09, {
          lineHeight: 1.04,
        }, "kinetic"),
        body(canvas, theme, "Say what the reader can do by the last slide, in one sentence.", {
          x: 0.06,
          y: 0.62,
          w: 0.6,
          h: 0.12,
        }, 0.03),
        line(canvas, { x: 0.06, y: 0.8, w: 0.88, h: 0.004 }, theme.panel),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.87, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pcar-point",
    name: "Premium point",
    hint: "One numbered point per slide, counter held at the top",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand, beat = 0 }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.08, w: 0.88, h: 0.004 }, theme.ink),
        text(
          canvas,
          `0${beat + 2}`,
          { x: 0.06, y: 0.1, w: 0.2, h: 0.05 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.03),
            fontWeight: 600,
            letterSpacing: Math.round(canvas.width * 0.0016),
            color: theme.accent,
          },
        ),
        body(canvas, theme, `0${beat + 2} / 05`, { x: 0.7, y: 0.11, w: 0.24, h: 0.03 }, 0.024, { align: "right" }),
        heading(canvas, theme, CAROUSEL_POINTS[beat].title, { x: 0.06, y: 0.24, w: 0.88, h: 0.3 }, 0.08),
        body(canvas, theme, CAROUSEL_POINTS[beat].body, { x: 0.06, y: 0.58, w: 0.7, h: 0.14 }),
        line(canvas, { x: 0.06, y: 0.8, w: 0.88, h: 0.004 }, theme.panel),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.87, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pcar-quote",
    name: "Premium quote",
    hint: "A pull quote with its attribution on the rule",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        text(
          canvas,
          "“",
          { x: 0.05, y: 0.06, w: 0.16, h: 0.1 },
          {
            fontFamily: "display",
            fontSize: Math.round(canvas.width * 0.16),
            fontWeight: 500,
            color: theme.accent,
            lineHeight: 0.8,
          },
          "pop",
        ),
        stamp(canvas, theme, "In their words", { x: 0.56, y: 0.1, w: 0.38, h: 0.032 }, theme.soft),
        heading(canvas, theme, "Use a sentence a customer actually said.", { x: 0.06, y: 0.22, w: 0.86, h: 0.32 }, 0.078, {
          lineHeight: 1.1,
        }),
        line(canvas, { x: 0.06, y: 0.62, w: 0.4, h: 0.004 }, theme.accent),
        body(canvas, theme, "Name · Role, with their permission", { x: 0.06, y: 0.66, w: 0.7, h: 0.07 }, 0.028, {
          color: theme.ink,
          fontWeight: 500,
        }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.87, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pcar-list",
    name: "Premium recap",
    hint: "The whole set on one numbered slide",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.08, w: 0.88, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "Recap", { x: 0.06, y: 0.1, w: 0.4, h: 0.032 }),
        heading(canvas, theme, "Everything, on one slide", { x: 0.06, y: 0.18, w: 0.88, h: 0.1 }, 0.06),
        ...[0, 1, 2, 3].flatMap((index) => {
          const y = 0.34 + index * 0.12;
          return [
            text(
              canvas,
              `0${index + 1}`,
              { x: 0.06, y, w: 0.1, h: 0.04 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.024),
                fontWeight: 600,
                letterSpacing: 1.2,
                color: theme.accent,
              },
            ),
            body(canvas, theme, PLACEHOLDER_LINES[index], { x: 0.18, y: y - 0.006, w: 0.7, h: 0.07 }, 0.03, {
              color: theme.ink,
              fontWeight: 500,
            }),
            line(canvas, { x: 0.06, y: y + 0.08, w: 0.88, h: 0.004 }, theme.panel),
          ];
        }),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.87, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pcar-cta",
    name: "Premium close",
    hint: "The last slide: one ask, stated once",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.06, y: 0.08, w: 0.88, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "05 / 05", { x: 0.06, y: 0.1, w: 0.4, h: 0.032 }, theme.soft),
        heading(canvas, theme, "One thing to do next.", { x: 0.06, y: 0.26, w: 0.88, h: 0.26 }, 0.09),
        body(canvas, theme, "Restate the benefit in the reader's words, then stop.", {
          x: 0.06,
          y: 0.56,
          w: 0.66,
          h: 0.1,
        }, 0.03),
        cta(canvas, theme, "Save this set", { x: 0.06, y: 0.71, w: 0.5, h: 0.07 }),
        line(canvas, { x: 0.06, y: 0.85, w: 0.88, h: 0.004 }, theme.panel),
        brandMark(canvas, theme, brand, { x: 0.06, y: 0.89, w: 0.6, h: 0.04 }),
      ]),
  },
];

/* ------------------------------------------------------------------ *
 * Premium stories — 4 families × 6 themes = 24
 *
 * Story chrome eats the top and bottom of the frame, so every element here
 * sits between 12% and 86% of the height.
 * ------------------------------------------------------------------ */

const PREMIUM_STORY_FAMILIES: ImageFamily[] = [
  {
    id: "pstory-masthead",
    name: "Premium story",
    hint: "A masthead line, one statement, the mark at the foot",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.08, y: 0.13, w: 0.84, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "Today", { x: 0.08, y: 0.15, w: 0.4, h: 0.032 }),
        heading(canvas, theme, "One thing worth stopping for.", { x: 0.08, y: 0.28, w: 0.84, h: 0.28 }, 0.088, {}, "kinetic"),
        body(canvas, theme, "Then a single line of context, and nothing else competing.", { x: 0.08, y: 0.6, w: 0.72, h: 0.1 }, 0.03),
        line(canvas, { x: 0.08, y: 0.78, w: 0.84, h: 0.004 }, theme.panel),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.82, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pstory-figure",
    name: "Premium story figure",
    hint: "One large figure with the sentence that explains it",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.08, y: 0.13, w: 0.84, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "Add your own figure", { x: 0.08, y: 0.15, w: 0.7, h: 0.032 }),
        heading(canvas, theme, "00", { x: 0.08, y: 0.26, w: 0.84, h: 0.26 }, 0.2, {
          color: theme.accent,
          letterSpacing: Math.round(canvas.width * -0.006),
        }, "pop"),
        line(canvas, { x: 0.08, y: 0.56, w: 0.4, h: 0.004 }, theme.ink),
        body(canvas, theme, "Say what the number counts, over what period, and where it came from.", {
          x: 0.08,
          y: 0.6,
          w: 0.76,
          h: 0.14,
        }, 0.03),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.82, w: 0.6, h: 0.04 }),
      ]),
  },
  {
    id: "pstory-question",
    name: "Premium story question",
    hint: "One question and two tap targets",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.08, y: 0.13, w: 0.84, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "Help us decide", { x: 0.08, y: 0.15, w: 0.7, h: 0.032 }),
        heading(canvas, theme, "Which one should we make next?", { x: 0.08, y: 0.28, w: 0.84, h: 0.2 }, 0.072, {
          align: "center",
        }),
        panel(canvas, { x: 0.1, y: 0.55, w: 0.8, h: 0.09 }, theme.panel, 0.03),
        text(
          canvas,
          "The first option",
          { x: 0.1, y: 0.55, w: 0.8, h: 0.09 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.03),
            fontWeight: 600,
            align: "center",
            color: theme.onPanel,
          },
        ),
        panel(canvas, { x: 0.1, y: 0.67, w: 0.8, h: 0.09 }, theme.panel, 0.03),
        text(
          canvas,
          "The second option",
          { x: 0.1, y: 0.67, w: 0.8, h: 0.09 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.03),
            fontWeight: 600,
            align: "center",
            color: theme.onPanel,
          },
        ),
        brandMark(canvas, theme, brand, { x: 0.25, y: 0.82, w: 0.5, h: 0.04 }, "center"),
      ]),
  },
  {
    id: "pstory-link",
    name: "Premium story link",
    hint: "A headline with the link bar held above the chrome",
    category: "Premium",
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      document(canvas, theme, [
        line(canvas, { x: 0.08, y: 0.13, w: 0.84, h: 0.004 }, theme.ink),
        stamp(canvas, theme, "New on the site", { x: 0.08, y: 0.15, w: 0.6, h: 0.032 }),
        heading(canvas, theme, "Read the whole thing.", { x: 0.08, y: 0.26, w: 0.84, h: 0.24 }, 0.086),
        body(canvas, theme, "One line on why it is worth the tap.", { x: 0.08, y: 0.53, w: 0.72, h: 0.08 }, 0.03),
        panel(canvas, { x: 0.08, y: 0.68, w: 0.84, h: 0.08 }, theme.accent, 0.02),
        text(
          canvas,
          "Link in bio",
          { x: 0.08, y: 0.68, w: 0.84, h: 0.08 },
          {
            fontFamily: "sans",
            fontSize: Math.round(canvas.width * 0.028),
            fontWeight: 600,
            align: "center",
            color: theme.onAccent,
          },
          "slide-left",
        ),
        brandMark(canvas, theme, brand, { x: 0.08, y: 0.82, w: 0.6, h: 0.04 }),
      ]),
  },
];

/* ------------------------------------------------------------------ *
 * Video templates
 * ------------------------------------------------------------------ */

interface VideoFamily {
  id: string;
  name: string;
  hint: string;
  category: string;
  duration: number;
  previewTime: number;
  themes?: string[];
  build: (input: FamilyContext) => StudioVideoDocument;
}

function expandVideos(families: VideoFamily[]): VideoTemplate[] {
  return families.flatMap((family) =>
    themesFor(family.themes).map((theme) => ({
      id: `${family.id}-${theme.id}`,
      name: `${family.name} · ${theme.name}`,
      hint: family.hint,
      category: family.category,
      background: theme.bg,
      duration: family.duration,
      previewTime: family.previewTime,
      build: ({ canvas, businessName }: TemplateInput) =>
        family.build({ canvas, theme, brand: businessName }),
    })),
  );
}

function scene(
  canvas: StudioCanvas,
  theme: Theme,
  duration: number,
  clips: StudioVideoClip[],
): StudioVideoDocument {
  return videoDocument(canvas, theme.bg, duration, clips);
}

const VIDEO_AD_FAMILIES: VideoFamily[] = [
  {
    id: "v-offer",
    name: "Hook, offer, ask",
    hint: "Three beats: the hook, the offer, the tap",
    category: "Video ads",
    duration: 10,
    previewTime: 3.6,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 10, [
        toClip(stamp(canvas, theme, "The offer", { x: 0.08, y: 0.12, w: 0.5, h: 0.045 }), 0.2, 9.5),
        toClip(heading(canvas, theme, "Start with the reason to keep watching.", {
          x: 0.08,
          y: 0.27,
          w: 0.84,
          h: 0.26,
        }, 0.082, {}, "kinetic"), 0.4, 2.8),
        toClip(heading(canvas, theme, "Then name the offer.", { x: 0.08, y: 0.3, w: 0.84, h: 0.22 }, 0.086, {}, "fade-up"), 3.4, 2.6),
        toClip(cta(canvas, theme, "Get the offer", { x: 0.08, y: 0.66, w: 0.48, h: 0.075 }), 6.2, 3.2),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.3, 9.6),
      ]),
  },
  {
    id: "v-problem",
    name: "Problem, fix, ask",
    hint: "Name the problem before the product",
    category: "Video ads",
    duration: 12,
    previewTime: 4.4,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 12, [
        toClip(stamp(canvas, theme, "The problem", { x: 0.08, y: 0.12, w: 0.6, h: 0.045 }, theme.accent), 0.3, 11.4),
        toClip(heading(canvas, theme, "The part that keeps going wrong.", { x: 0.08, y: 0.28, w: 0.84, h: 0.24 }, 0.08, {}, "typewriter"), 0.4, 3.2),
        toClip(heading(canvas, theme, "The fix is smaller than you think.", { x: 0.08, y: 0.3, w: 0.84, h: 0.24 }, 0.078, {}, "fade-up"), 3.8, 3.6),
        toClip(cta(canvas, theme, "See how it works", { x: 0.08, y: 0.64, w: 0.5, h: 0.075 }), 7.6, 3.8),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.3, 11.6),
      ]),
  },
  {
    id: "v-features",
    name: "Three features",
    hint: "One feature per beat, then the ask",
    category: "Video ads",
    duration: 12,
    previewTime: 4.8,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 12, [
        toClip(heading(canvas, theme, "Three reasons it works", { x: 0.08, y: 0.14, w: 0.84, h: 0.14 }, 0.062), 0.4, 2.6),
        ...[0, 1, 2].flatMap((index) => {
          const start = 3 + index * 2.2;
          return [
            toClip(
              text(
                canvas,
                `0${index + 1}`,
                { x: 0.08, y: 0.36, w: 0.16, h: 0.07 },
                {
                  fontFamily: "sans",
                  fontSize: Math.round(canvas.width * 0.034),
                  fontWeight: 600,
                  color: theme.accent,
                },
              ),
              start,
              2.1,
            ),
            toClip(
              heading(canvas, theme, PLACEHOLDER_REASONS[index], { x: 0.08, y: 0.44, w: 0.84, h: 0.2 }, 0.07, {}, "kinetic"),
              start + 0.1,
              2,
            ),
          ];
        }),
        toClip(cta(canvas, theme, "Learn more", { x: 0.08, y: 0.72, w: 0.44, h: 0.075 }), 9.8, 1.8),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.3, 11.6),
      ]),
  },
  {
    id: "v-proof",
    name: "Testimonial beat",
    hint: "A customer line held long enough to read",
    category: "Video ads",
    duration: 10,
    previewTime: 3,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 10, [
        toClip(
          text(
            canvas,
            "“",
            { x: 0.06, y: 0.07, w: 0.2, h: 0.16 },
            {
              fontFamily: "display",
              fontSize: Math.round(canvas.width * 0.2),
              fontWeight: 500,
              color: theme.accent,
              lineHeight: 0.8,
            },
            "pop",
          ),
          0.4,
          5,
        ),
        toClip(heading(canvas, theme, "The sentence your customer said.", { x: 0.08, y: 0.26, w: 0.84, h: 0.28 }, 0.066, {
          lineHeight: 1.12,
        }, "fade-up"), 0.6, 4.8),
        toClip(
          text(
            canvas,
            "Name · Role, Company",
            { x: 0.08, y: 0.58, w: 0.7, h: 0.055 },
            {
              fontFamily: "sans",
              fontSize: Math.round(canvas.width * 0.028),
              fontWeight: 600,
              color: theme.ink,
            },
          ),
          1.4,
          4.2,
        ),
        toClip(cta(canvas, theme, "Start today", { x: 0.08, y: 0.68, w: 0.44, h: 0.075 }), 5.8, 3.4),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.3, 9.4),
      ]),
  },
  {
    id: "v-countdown",
    name: "Countdown offer",
    hint: "Three, two, one, then the ask",
    category: "Video ads",
    duration: 9,
    previewTime: 1.4,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 9, [
        ...["3", "2", "1"].map((number, index) =>
          toClip(
            heading(canvas, theme, number, { x: 0.1, y: 0.24, w: 0.8, h: 0.4 }, 0.32, { align: "center" }, "pop"),
            index * 1.4,
            1.35,
          ),
        ),
        toClip(heading(canvas, theme, "Now the offer", { x: 0.08, y: 0.5, w: 0.84, h: 0.14 }, 0.094, {
          align: "center",
        }, "kinetic"), 4.4, 2.2),
        toClip(cta(canvas, theme, "Tap to claim", { x: 0.24, y: 0.68, w: 0.52, h: 0.075 }), 4.6, 3.2),
        toClip(brandMark(canvas, theme, brand, { x: 0.25, y: 0.86, w: 0.5, h: 0.04 }, "center"), 0.3, 8.4),
      ]),
  },
  {
    id: "v-reveal",
    name: "Brand reveal",
    hint: "A wipe into the name and the tagline",
    category: "Video ads",
    duration: 8,
    previewTime: 3.2,
    themes: FIVE,
    build: ({ canvas, theme, brand }) => {
      // The accent block fills the frame for the whole cut, so every line on it
      // is set in the on-accent colour rather than the page ink.
      const onAccent = { ...theme, ink: theme.onAccent, soft: theme.onAccent };
      return scene(canvas, theme, 8, [
        toClip(panel(canvas, { x: 0, y: 0, w: 1, h: 1 }, theme.accent, 0), 0, 8),
        toClip(heading(canvas, onAccent, brand || "Your brand", { x: 0.1, y: 0.36, w: 0.8, h: 0.16 }, 0.1, {
          align: "center",
        }, "blur-in"), 1.6, 4.4),
        toClip(body(canvas, onAccent, "The one line that says what you do.", { x: 0.12, y: 0.56, w: 0.76, h: 0.07 }, 0.03, {
          align: "center",
        }), 2.8, 4),
        toClip(cta(canvas, theme, "On the App Store", { x: 0.24, y: 0.7, w: 0.52, h: 0.075 }, "ink"), 3.4, 3.6),
      ]);
    },
  },
];

const MOTION_FAMILIES: VideoFamily[] = [
  {
    id: "m-kinetic",
    name: "Kinetic statement",
    hint: "Three phrases, word-led, one hold",
    category: "Motion",
    duration: 8,
    previewTime: 2.6,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 8, [
        toClip(heading(canvas, theme, "Say it once.", { x: 0.08, y: 0.3, w: 0.84, h: 0.2 }, 0.1, {}, "kinetic"), 0.2, 2.4),
        toClip(heading(canvas, theme, "Then say it smaller.", { x: 0.08, y: 0.32, w: 0.84, h: 0.2 }, 0.09, {}, "typewriter"), 2.8, 2.4),
        toClip(heading(canvas, theme, "Then stop.", { x: 0.08, y: 0.34, w: 0.84, h: 0.18 }, 0.11, {}, "blur-in"), 5.4, 2.2),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.84, w: 0.5, h: 0.04 }), 0.4, 7.2),
      ]),
  },
  {
    id: "m-typewriter",
    name: "Typewriter line",
    hint: "A single line typed out, then a subtitle",
    category: "Motion",
    duration: 7,
    previewTime: 3.4,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 7, [
        toClip(heading(canvas, theme, "A line that types itself out.", { x: 0.1, y: 0.34, w: 0.8, h: 0.2 }, 0.078, {
          align: "center",
        }, "typewriter"), 0.4, 4.4),
        toClip(body(canvas, theme, "Then a subtitle underneath it.", { x: 0.14, y: 0.58, w: 0.72, h: 0.06 }, 0.03, {
          align: "center",
        }), 2.6, 3.4),
        toClip(brandMark(canvas, theme, brand, { x: 0.25, y: 0.84, w: 0.5, h: 0.04 }, "center"), 0.6, 6),
      ]),
  },
  {
    id: "m-tiles",
    name: "Tile grid",
    hint: "Four tiles landing in sequence",
    category: "Motion",
    duration: 9,
    previewTime: 4.6,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 9, [
        toClip(heading(canvas, theme, "Four things, in order", { x: 0.08, y: 0.1, w: 0.84, h: 0.1 }, 0.056), 0.2, 8.4),
        ...[0, 1, 2, 3].flatMap((index) => {
          const x = index % 2 === 0 ? 0.08 : 0.54;
          const y = index < 2 ? 0.28 : 0.58;
          const start = 0.6 + index * 0.7;
          return [
            toClip(panel(canvas, { x, y, w: 0.38, h: 0.26 }, theme.panel, 0.02, "pop"), start, Math.max(0.6, 8.6 - start)),
            toClip(
              body(canvas, theme, PLACEHOLDER_SHORT[index], { x: x + 0.03, y: y + 0.1, w: 0.32, h: 0.1 }, 0.03, {
                color: theme.onPanel,
                fontWeight: 500,
              }),
              start + 0.3,
              Math.max(0.6, 8.4 - (start + 0.3)),
            ),
          ];
        }),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.9, w: 0.5, h: 0.04 }), 0.4, 8.2),
      ]),
  },
  {
    id: "m-lower-thirds",
    name: "Lower thirds",
    hint: "Three names or moments, captioned",
    category: "Motion",
    duration: 12,
    previewTime: 2.4,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 12, [
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.1, w: 0.5, h: 0.04 }), 0.2, 11.4),
        ...PLACEHOLDER_MOMENTS.map((line, index) =>
          toClip(
            text(
              canvas,
              line,
              { x: 0.06, y: 0.68, w: 0.86, h: 0.12 },
              {
                fontFamily: "sans",
                fontSize: Math.round(canvas.width * 0.042),
                fontWeight: 600,
                background: theme.ink,
                color: theme.dark ? theme.bg : theme.bg,
                padding: Math.round(canvas.width * 0.022),
              },
              "lower-third",
            ),
            0.8 + index * 3.6,
            3.2,
          ),
        ),
      ]),
  },
  {
    id: "m-wipe",
    name: "Colour wipe",
    hint: "A colour block wiped in behind the headline",
    category: "Motion",
    duration: 8,
    previewTime: 3.8,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 8, [
        toClip(heading(canvas, theme, "One idea, one frame", { x: 0.08, y: 0.22, w: 0.84, h: 0.22 }, 0.088, {}, "slide-left"), 0.3, 7.2),
        toClip(panel(canvas, { x: 0.08, y: 0.56, w: 0.62, h: 0.1 }, theme.accent, 0.05, "wipe"), 2.4, 4.4),
        toClip(body(canvas, theme, "Then the line that supports it.", { x: 0.08, y: 0.56, w: 0.62, h: 0.1 }, 0.032, {
          color: theme.onAccent,
          align: "center",
        }), 2.9, 3.9),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.84, w: 0.5, h: 0.04 }), 0.4, 7.2),
      ]),
  },
  {
    id: "m-titles",
    name: "Title and credit",
    hint: "A title card with its subtitle and credit lines",
    category: "Motion",
    duration: 10,
    previewTime: 3.6,
    themes: FIVE,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 10, [
        toClip(heading(canvas, theme, "A title that earns its pause", { x: 0.1, y: 0.3, w: 0.8, h: 0.2 }, 0.076, {
          align: "center",
        }, "blur-in"), 0.6, 5.2),
        toClip(body(canvas, theme, "A subtitle for the part people miss.", { x: 0.14, y: 0.54, w: 0.72, h: 0.06 }, 0.03, {
          align: "center",
        }), 1.8, 4.2),
        toClip(line(canvas, { x: 0.4, y: 0.66, w: 0.2, h: 0.004 }, theme.panel), 2.4, 3.4),
        toClip(brandMark(canvas, theme, brand, { x: 0.28, y: 0.76, w: 0.44, h: 0.04 }, "center"), 0.8, 8.8),
      ]),
  },
];

/* ------------------------------------------------------------------ *
 * Premium motion — 6 families × 5 themes = 30
 *
 * Motion graphics rather than talking cards: every cut is choreographed in
 * two or three beats, type enters on its own cue, and a single accent move
 * (a wipe, a bar, a bracket) carries the eye between statements.
 * ------------------------------------------------------------------ */

const PREMIUM_MOTION_FAMILIES: VideoFamily[] = [
  {
    id: "pv-stack",
    name: "Kinetic stack",
    hint: "Three lines land one after another, then the mark",
    category: "Premium motion",
    duration: 10,
    previewTime: 3.4,
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 10, [
        toClip(stamp(canvas, theme, "Three beats", { x: 0.08, y: 0.1, w: 0.5, h: 0.035 }), 0.3, 9.2),
        toClip(heading(canvas, theme, "Say it.", { x: 0.08, y: 0.24, w: 0.84, h: 0.16 }, 0.098, {}, "kinetic"), 0.4, 2.2),
        toClip(heading(canvas, theme, "Then say it again.", { x: 0.08, y: 0.42, w: 0.84, h: 0.16 }, 0.098, {}, "kinetic"), 2.9, 2.4),
        toClip(heading(canvas, theme, "Then stop.", { x: 0.08, y: 0.6, w: 0.84, h: 0.16 }, 0.098, {}, "blur-in"), 5.6, 2.4),
        toClip(panel(canvas, { x: 0.08, y: 0.8, w: 0.3, h: 0.008 }, theme.accent, 0, "wipe"), 4.6, 4.6),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.4, 9.0),
      ]),
  },
  {
    id: "pv-progress",
    name: "Progress sweep",
    hint: "A figure, then three bars filling in behind it",
    category: "Premium motion",
    duration: 9,
    previewTime: 3.2,
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 9, [
        toClip(stamp(canvas, theme, "Where it stands", { x: 0.08, y: 0.1, w: 0.6, h: 0.035 }), 0.3, 8.4),
        toClip(heading(canvas, theme, "00%", { x: 0.08, y: 0.18, w: 0.84, h: 0.2 }, 0.17, {
          color: theme.accent,
          letterSpacing: Math.round(canvas.width * -0.005),
        }, "pop"), 0.4, 3.4),
        toClip(panel(canvas, { x: 0.08, y: 0.5, w: 0.84, h: 0.012 }, theme.panel, 0), 0.3, 8.4),
        toClip(panel(canvas, { x: 0.08, y: 0.5, w: 0.84, h: 0.012 }, theme.accent, 0, "wipe"), 2.0, 6.4),
        toClip(body(canvas, theme, "Say what the figure counts, and over what period.", { x: 0.08, y: 0.56, w: 0.7, h: 0.07 }, 0.03), 1.6, 6.8),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.4, 8.4),
      ]),
  },
  {
    id: "pv-chapters",
    name: "Chapter card",
    hint: "Three numbered chapters, one every three seconds",
    category: "Premium motion",
    duration: 10,
    previewTime: 7.4,
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 10, [
        toClip(stamp(canvas, theme, "Chapters", { x: 0.08, y: 0.1, w: 0.5, h: 0.035 }), 0.4, 9.2),
        ...[0, 1, 2].flatMap((index) => {
          const y = 0.22 + index * 0.2;
          const start = 0.6 + index * 2.7;
          // Chapters accumulate: the card builds into a contents list instead of
          // leaving one lonely number on an empty frame.
          return [
            toClip(
              heading(canvas, theme, `0${index + 1}`, { x: 0.08, y, w: 0.2, h: 0.14 }, 0.1, {
                color: theme.accent,
              }, "pop"),
              start,
              10 - start,
            ),
            toClip(
              body(canvas, theme, PLACEHOLDER_LINES[index], { x: 0.3, y: y + 0.02, w: 0.6, h: 0.07 }, 0.03, {
                color: theme.ink,
                fontWeight: 500,
              }),
              start + 0.3,
              10 - start - 0.3,
            ),
          ];
        }),
        toClip(line(canvas, { x: 0.08, y: 0.82, w: 0.84, h: 0.004 }, theme.panel), 0.4, 9.2),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.6, 9.0),
      ]),
  },
  {
    id: "pv-lower",
    name: "Lower third system",
    hint: "A name, a role, and the bar that lands under them",
    category: "Premium motion",
    duration: 8,
    previewTime: 3.0,
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 8, [
        toClip(heading(canvas, theme, "The name", { x: 0.08, y: 0.26, w: 0.84, h: 0.16 }, 0.09, {}, "blur-in"), 0.3, 5.2),
        toClip(body(canvas, theme, "The role, and the one line of context worth keeping.", { x: 0.08, y: 0.44, w: 0.74, h: 0.07 }, 0.03), 1.0, 4.4),
        toClip(panel(canvas, { x: 0.08, y: 0.74, w: 0.56, h: 0.052 }, theme.accent, 0.01, "lower-third"), 0.8, 6.4),
        toClip(text(canvas, "Name · Role", { x: 0.1, y: 0.74, w: 0.52, h: 0.052 }, {
          fontFamily: "sans",
          fontSize: Math.round(canvas.width * 0.024),
          fontWeight: 600,
          color: theme.onAccent,
        }, "lower-third"), 1.2, 6.0),
        toClip(brandMark(canvas, theme, brand, { x: 0.08, y: 0.86, w: 0.5, h: 0.04 }), 0.4, 7.4),
      ]),
  },
  {
    id: "pv-split",
    name: "Split reveal",
    hint: "A colour panel holds one half, the argument types on the other",
    category: "Premium motion",
    duration: 10,
    previewTime: 4.6,
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) => {
      const onAccent = { ...theme, ink: theme.onAccent, soft: theme.onAccent };
      return scene(canvas, theme, 10, [
        toClip(panel(canvas, { x: 0, y: 0, w: 0.42, h: 1 }, theme.accent, 0, "slide-right"), 0, 10),
        toClip(stamp(canvas, onAccent, "The reveal", { x: 0.05, y: 0.1, w: 0.32, h: 0.03 }, theme.onAccent), 0.4, 9.4),
        toClip(heading(canvas, onAccent, "The left side holds the frame.", { x: 0.05, y: 0.24, w: 0.32, h: 0.3 }, 0.05, {
          lineHeight: 1.1,
        }, "fade-up"), 0.8, 8.8),
        toClip(heading(canvas, theme, "The right side makes the argument.", { x: 0.5, y: 0.26, w: 0.44, h: 0.24 }, 0.058, {}, "typewriter"), 1.4, 7.8),
        toClip(body(canvas, theme, "Then the sentence that supports it, three lines at most.", {
          x: 0.5,
          y: 0.54,
          w: 0.44,
          h: 0.16,
        }, 0.028), 2.4, 6.8),
        toClip(cta(canvas, theme, "Read the rest", { x: 0.5, y: 0.76, w: 0.38, h: 0.07 }), 3.2, 5.8),
        toClip(brandMark(canvas, onAccent, brand, { x: 0.05, y: 0.86, w: 0.3, h: 0.04 }), 0.6, 9.0),
      ]);
    },
  },
  {
    id: "pv-lockup",
    name: "Logo lockup",
    hint: "Hairlines close in around the name and its one line",
    category: "Premium motion",
    duration: 8,
    previewTime: 3.6,
    themes: PREMIUM_SIX,
    build: ({ canvas, theme, brand }) =>
      scene(canvas, theme, 8, [
        toClip(line(canvas, { x: 0.1, y: 0.3, w: 0.8, h: 0.004 }, theme.panel), 0.3, 7.4),
        toClip(line(canvas, { x: 0.1, y: 0.7, w: 0.8, h: 0.004 }, theme.panel), 0.6, 7.2),
        toClip(heading(canvas, theme, brand || "Your brand", { x: 0.1, y: 0.36, w: 0.8, h: 0.16 }, 0.098, {
          align: "center",
        }, "pop"), 0.8, 6.4),
        toClip(body(canvas, theme, "The one line that says what you do.", { x: 0.14, y: 0.55, w: 0.72, h: 0.06 }, 0.03, {
          align: "center",
        }), 1.6, 5.6),
        toClip(dot(canvas, { x: 0.47, y: 0.63, w: 0.06, h: 0.034 }, theme.accent), 0.5, 7.2),
      ]),
  },
];

/* ------------------------------------------------------------------ *
 * Published catalogs
 * ------------------------------------------------------------------ */

export const POST_TEMPLATES = expandImages(POST_FAMILIES);
export const PREMIUM_POST_TEMPLATES = expandImages(PREMIUM_POST_FAMILIES);
export const CAROUSEL_TEMPLATES = expandImages(CAROUSEL_FAMILIES);
export const PREMIUM_CAROUSEL_TEMPLATES = expandImages(PREMIUM_CAROUSEL_FAMILIES);
export const STORY_TEMPLATES = expandImages(STORY_FAMILIES);
export const PREMIUM_STORY_TEMPLATES = expandImages(PREMIUM_STORY_FAMILIES);
export const PRODUCT_TEMPLATES = expandImages(PRODUCT_FAMILIES);
export const SEASONAL_TEMPLATES = expandImages(SEASONAL_FAMILIES);
export const PREMIUM_AD_TEMPLATES = expandAds(PREMIUM_AD_FAMILIES);
export const CATALOG_AD_TEMPLATES = [...expandAds(AD_FAMILIES), ...PREMIUM_AD_TEMPLATES];
export const VIDEO_AD_TEMPLATES = expandVideos(VIDEO_AD_FAMILIES);
export const MOTION_TEMPLATES = expandVideos(MOTION_FAMILIES);
export const PREMIUM_MOTION_TEMPLATES = expandVideos(PREMIUM_MOTION_FAMILIES);

/** The same ad layouts, offered inside the image studio's gallery. */
const AD_AS_IMAGES: StudioTemplate[] = CATALOG_AD_TEMPLATES.map((template) => ({
  id: template.id,
  name: template.name,
  hint: template.hint,
  category: "Image ads" as const,
  build: template.build,
}));

export const IMAGE_TEMPLATES: StudioTemplate[] = [
  ...ESSENTIAL_IMAGE_TEMPLATES,
  ...POST_TEMPLATES,
  ...CAROUSEL_TEMPLATES,
  ...STORY_TEMPLATES,
  ...AD_AS_IMAGES,
  ...PRODUCT_TEMPLATES,
  ...SEASONAL_TEMPLATES,
  ...PREMIUM_POST_TEMPLATES,
  ...PREMIUM_CAROUSEL_TEMPLATES,
  ...PREMIUM_STORY_TEMPLATES,
];

export const AD_TEMPLATES: AdTemplate[] = [...ESSENTIAL_AD_TEMPLATES, ...CATALOG_AD_TEMPLATES];

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  ...ESSENTIAL_VIDEO_TEMPLATES,
  ...VIDEO_AD_TEMPLATES,
  ...MOTION_TEMPLATES,
  ...PREMIUM_MOTION_TEMPLATES,
];

/**
 * Builds a five-slide set from any carousel template: the cover, three points
 * and the close, all in the theme that was picked. Returns null for ids that
 * are not carousel templates, so callers fall back to a single slide.
 */
export function carouselSlides(
  templateId: string,
  input: TemplateInput,
): { label: string; document: StudioImageDocument }[] | null {
  // Both the house carousel and the premium one build the same five-slide
  // shape; the id prefix picks which family set supplies the slides.
  const match = /^(p?car)-(cover|point|quote|list|cta)-([a-z]+)$/.exec(templateId);
  if (!match) return null;
  const theme = THEME_BY_ID.get(match[3]);
  if (!theme) return null;

  const prefix = match[1];
  const families = prefix === "pcar" ? PREMIUM_CAROUSEL_FAMILIES : CAROUSEL_FAMILIES;
  const context = { canvas: input.canvas, theme, brand: input.businessName };
  const build = (suffix: string, beat?: number) =>
    families.find((family) => family.id === `${prefix}-${suffix}`)?.build({ ...context, beat }) ?? null;

  const cover = build("cover");
  const close = build("cta");
  if (!cover || !close) return null;

  const points = [0, 1, 2]
    .map((beat) => build("point", beat))
    .filter((document): document is StudioImageDocument => document !== null);

  return [
    { label: "01 Cover", document: cover },
    ...points.map((document, index) => ({ label: `0${index + 2} Point`, document })),
    { label: "05 Close", document: close },
  ];
}

export { adLayoutToVideo };
export type { AdTemplate, StudioTemplate, VideoTemplate };
