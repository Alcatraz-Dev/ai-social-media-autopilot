import { z } from "zod";

/* ------------------------------------------------------------------ *
 * Studio document
 *
 * One model drives the video editor, the image editor and the ad creator.
 * Everything the AI proposes is expressed through these fields, so a plan
 * can only ever produce operations the renderer actually supports.
 * ------------------------------------------------------------------ */

export const MOTION_KEYS = [
  "none",
  "fade",
  "fade-up",
  "fade-down",
  "slide-left",
  "slide-right",
  "pop",
  "blur-in",
  "wipe",
  "typewriter",
  "kinetic",
  "lower-third",
] as const;

export type MotionKey = (typeof MOTION_KEYS)[number];

export const MOTION_LABELS: Record<MotionKey, string> = {
  none: "Still",
  fade: "Fade",
  "fade-up": "Fade up",
  "fade-down": "Drop in",
  "slide-left": "Slide left",
  "slide-right": "Slide right",
  pop: "Pop",
  "blur-in": "Blur in",
  wipe: "Wipe",
  typewriter: "Typewriter",
  kinetic: "Kinetic words",
  "lower-third": "Lower third bar",
};

const FONT_FAMILIES = ["sans", "display", "mono"] as const;

export const textStyleSchema = z.object({
  content: z.string().max(400).default("Your headline"),
  fontFamily: z.enum(FONT_FAMILIES).default("sans"),
  fontSize: z.number().min(8).max(400).default(72),
  fontWeight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)]).default(600),
  color: z.string().max(40).default("#141414"),
  align: z.enum(["left", "center", "right"]).default("left"),
  letterSpacing: z.number().min(-10).max(40).default(0),
  lineHeight: z.number().min(0.8).max(3).default(1.15),
  uppercase: z.boolean().default(false),
  italic: z.boolean().default(false),
  /** Chip behind the text, used by lower thirds and CTA cards. */
  background: z.string().max(40).nullable().default(null),
  padding: z.number().min(0).max(120).default(0),
});

export const shapeSchema = z.object({
  type: z.enum(["rect", "ellipse", "line"]).default("rect"),
  fill: z.string().max(40).default("#141414"),
  stroke: z.string().max(40).nullable().default(null),
  strokeWidth: z.number().min(0).max(80).default(0),
});

const elementBase = {
  id: z.string().min(1).max(64),
  name: z.string().max(80).optional(),
  x: z.number().default(0),
  y: z.number().default(0),
  width: z.number().min(4).default(600),
  height: z.number().min(4).default(200),
  rotation: z.number().min(-360).max(360).default(0),
  opacity: z.number().min(0).max(1).default(1),
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
};

export const elementSchema = z.object({
  ...elementBase,
  kind: z.enum(["text", "image", "shape"]),
  mediaId: z.string().uuid().nullable().optional(),
  src: z.string().max(2048).nullable().optional(),
  filename: z.string().max(200).nullable().optional(),
  fit: z.enum(["cover", "contain"]).default("cover"),
  radius: z.number().min(0).max(500).default(0),
  motion: z.enum(MOTION_KEYS).default("none"),
  text: textStyleSchema.optional(),
  shape: shapeSchema.optional(),
});

export type StudioElement = z.infer<typeof elementSchema>;
export type StudioTextStyle = z.infer<typeof textStyleSchema>;
export type StudioShape = z.infer<typeof shapeSchema>;

export const videoClipSchema = elementSchema.extend({
  trackId: z.string().min(1).max(64),
  type: z.enum(["video", "image", "text", "shape", "audio"]),
  start: z.number().min(0).default(0),
  duration: z.number().min(0.1).max(600).default(3),
  /** Seconds trimmed from the start of the source file. */
  trimStart: z.number().min(0).default(0),
  trimEnd: z.number().min(0).nullable().default(null),
  volume: z.number().min(0).max(2).default(1),
});

export type StudioVideoClip = z.infer<typeof videoClipSchema>;

export const videoTrackSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(60).default("Track"),
  kind: z.enum(["video", "overlay", "audio"]).default("overlay"),
  muted: z.boolean().default(false),
  hidden: z.boolean().default(false),
});

export type StudioVideoTrack = z.infer<typeof videoTrackSchema>;

export const canvasSchema = z.object({
  width: z.number().min(16).max(4096).default(1080),
  height: z.number().min(16).max(4096).default(1350),
  background: z.string().max(40).default("#f6f2ea"),
});

export type StudioCanvas = z.infer<typeof canvasSchema>;

/**
 * A carousel set is five ordinary image projects that know about each other.
 * The membership lives in each slide's document so slide navigation and review
 * links need no extra table, and every slide stays editable on its own.
 */
export const setInfoSchema = z.object({
  id: z.string().min(1).max(64),
  index: z.number().int().min(0).default(0),
  total: z.number().int().min(1).max(12).default(1),
  ids: z.array(z.string().min(1)).max(12).default([]),
  label: z.string().max(40).default(""),
});

export type StudioSetInfo = z.infer<typeof setInfoSchema>;

export const imageDocumentSchema = z.object({
  kind: z.literal("image"),
  version: z.literal(1).default(1),
  canvas: canvasSchema,
  elements: z.array(elementSchema).max(60).default([]),
  /** Present only when this slide belongs to a carousel set. */
  set: setInfoSchema.nullable().optional(),
});

export const videoDocumentSchema = z.object({
  kind: z.literal("video"),
  version: z.literal(1).default(1),
  canvas: canvasSchema,
  duration: z.number().min(0.5).max(600).default(15),
  tracks: z.array(videoTrackSchema).max(8).default([]),
  clips: z.array(videoClipSchema).max(120).default([]),
  /** Keep the audio of the base video track. */
  originalAudio: z.boolean().default(true),
});

export const studioDocumentSchema = z.discriminatedUnion("kind", [
  imageDocumentSchema,
  videoDocumentSchema,
]);

export type StudioImageDocument = z.infer<typeof imageDocumentSchema>;
export type StudioVideoDocument = z.infer<typeof videoDocumentSchema>;
export type StudioDocument = z.infer<typeof studioDocumentSchema>;

/* ------------------------------------------------------------------ *
 * Canvas presets — real platform sizes, not invented ones.
 * ------------------------------------------------------------------ */

export interface CanvasPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  group: "Social" | "Video" | "Advertising";
  hint: string;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: "ig-square", label: "Instagram square", width: 1080, height: 1080, group: "Social", hint: "Feed · 1:1" },
  { id: "ig-portrait", label: "Instagram portrait", width: 1080, height: 1350, group: "Social", hint: "Feed · 4:5" },
  { id: "story", label: "Story / Reel", width: 1080, height: 1920, group: "Social", hint: "Vertical · 9:16" },
  { id: "tiktok", label: "TikTok", width: 1080, height: 1920, group: "Social", hint: "Vertical · 9:16" },
  { id: "carousel", label: "Carousel slide", width: 1080, height: 1350, group: "Social", hint: "Swipeable · 4:5" },
  { id: "linkedin", label: "LinkedIn graphic", width: 1200, height: 627, group: "Social", hint: "Feed · 1.91:1" },
  { id: "youtube-thumb", label: "YouTube thumbnail", width: 1280, height: 720, group: "Video", hint: "16:9" },
  { id: "youtube-hd", label: "YouTube / landscape", width: 1920, height: 1080, group: "Video", hint: "16:9" },
  { id: "vertical-video", label: "Vertical video", width: 1080, height: 1920, group: "Video", hint: "9:16" },
  { id: "square-video", label: "Square video", width: 1080, height: 1080, group: "Video", hint: "1:1" },
  { id: "fb-ad", label: "Facebook ad", width: 1200, height: 1200, group: "Advertising", hint: "1:1" },
  { id: "banner", label: "Wide banner", width: 1500, height: 500, group: "Advertising", hint: "3:1" },
];

export const DEFAULT_IMAGE_CANVAS = CANVAS_PRESETS[1];
export const DEFAULT_VIDEO_CANVAS = CANVAS_PRESETS[8];

export function presetByAspect(width: number, height: number) {
  return CANVAS_PRESETS.find((preset) => preset.width === width && preset.height === height);
}

export function newId(prefix = "el"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export const DEFAULT_TRACKS: StudioVideoTrack[] = [
  { id: "main", name: "Main video", kind: "video", muted: false, hidden: false },
  { id: "overlay", name: "Overlays", kind: "overlay", muted: false, hidden: false },
];

export function createImageDocument(
  canvas: StudioCanvas = {
    width: DEFAULT_IMAGE_CANVAS.width,
    height: DEFAULT_IMAGE_CANVAS.height,
    background: "#f6f2ea",
  },
  elements: StudioElement[] = [],
): StudioImageDocument {
  return { kind: "image", version: 1, canvas, elements };
}

export function createVideoDocument(
  canvas: StudioCanvas = {
    width: DEFAULT_VIDEO_CANVAS.width,
    height: DEFAULT_VIDEO_CANVAS.height,
    background: "#101014",
  },
  tracks: StudioVideoTrack[] = DEFAULT_TRACKS,
  clips: StudioVideoClip[] = [],
  duration = 15,
): StudioVideoDocument {
  return {
    kind: "video",
    version: 1,
    canvas,
    duration,
    tracks,
    clips,
    originalAudio: true,
  };
}

export function createTextElement(overrides: Partial<StudioElement> = {}): StudioElement {
  return {
    id: newId("tx"),
    kind: "text",
    x: 90,
    y: 640,
    width: 900,
    height: 260,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    fit: "cover",
    radius: 0,
    motion: "fade-up",
    text: {
      content: "Say something worth stopping for",
      fontFamily: "display",
      fontSize: 92,
      fontWeight: 500,
      color: "#141414",
      align: "left",
      letterSpacing: -1,
      lineHeight: 1.1,
      uppercase: false,
      italic: false,
      background: null,
      padding: 0,
    },
    ...overrides,
  };
}

/** Overlay clips are elements with a place on the timeline. */
export function elementToClip(
  element: StudioElement,
  trackId: string,
  start: number,
  duration: number,
): StudioVideoClip {
  const base: StudioVideoClip = {
    ...element,
    trackId,
    type: element.kind,
    start,
    duration,
    trimStart: 0,
    trimEnd: null,
    volume: 1,
  };
  return base;
}

export function clipToElement(clip: StudioVideoClip): StudioElement {
  return {
    id: clip.id,
    name: clip.name,
    kind: clip.kind,
    x: clip.x,
    y: clip.y,
    width: clip.width,
    height: clip.height,
    rotation: clip.rotation,
    opacity: clip.opacity,
    locked: clip.locked,
    hidden: clip.hidden,
    mediaId: clip.mediaId,
    src: clip.src,
    filename: clip.filename,
    fit: clip.fit,
    radius: clip.radius,
    motion: clip.motion,
    text: clip.text,
    shape: clip.shape,
  };
}

export function documentDuration(doc: StudioVideoDocument): number {
  const end = doc.clips.reduce((max, clip) => Math.max(max, clip.start + clip.duration), 0);
  return Math.max(0.5, Math.min(600, Math.max(doc.duration, end)));
}
