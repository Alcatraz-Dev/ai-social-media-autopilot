import type { MotionKey } from "@/lib/studio/types";

/**
 * Animation presets are pure functions of time so the DOM preview and the
 * server render agree. The preview consumes CSS output; the renderer consumes
 * `overlayMotion()` for the subset FFmpeg can bake into x/y expressions.
 */

export const MOTION_DURATION = 0.55;

export interface MotionState {
  opacity: number;
  /** Pixels relative to the element's own frame, at canvas scale. */
  translateX: number;
  translateY: number;
  scale: number;
  blur: number;
  /** Fraction of the element revealed from the left, 1 = full. */
  reveal: number;
  visibleChars: number | null;
}

const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

/** Progress of an entrance animation, 0 → 1, including the exit fade. */
export function motionProgress(localTime: number, duration: number, preset: MotionKey) {
  const enterDuration = preset === "typewriter" || preset === "kinetic" ? Math.min(duration * 0.8, 0.9) : MOTION_DURATION;
  return clamp01(localTime / Math.max(0.001, enterDuration));
}

export function computeMotion(
  preset: MotionKey,
  localTime: number,
  duration: number,
  textLength = 0,
): MotionState {
  const plain: MotionState = {
    opacity: 1,
    translateX: 0,
    translateY: 0,
    scale: 1,
    blur: 0,
    reveal: 1,
    visibleChars: null,
  };
  if (preset === "none") return plain;

  const progress = motionProgress(localTime, duration, preset);
  const eased = easeOut(progress);
  // Everything that is not an explicit hold fades out over the last 0.25s.
  const exit = clamp01((duration - localTime) / 0.25);

  if (preset === "lower-third") {
    // Bar slides in, then the whole block holds and lifts away at the end.
    return {
      ...plain,
      opacity: Math.min(eased, exit),
      translateY: (1 - eased) * 36,
      reveal: eased,
    };
  }
  if (preset === "typewriter") {
    return {
      ...plain,
      opacity: exit,
      visibleChars: Math.round(eased * Math.max(1, textLength)),
    };
  }
  if (preset === "kinetic") {
    return { ...plain, opacity: exit };
  }

  switch (preset) {
    case "fade":
      return { ...plain, opacity: Math.min(eased, exit) };
    case "fade-up":
      return { ...plain, opacity: Math.min(eased, exit), translateY: (1 - eased) * 48 };
    case "fade-down":
      return { ...plain, opacity: Math.min(eased, exit), translateY: -(1 - eased) * 48 };
    case "slide-left":
      return { ...plain, opacity: Math.min(eased, exit), translateX: (1 - eased) * 140 };
    case "slide-right":
      return { ...plain, opacity: Math.min(eased, exit), translateX: -(1 - eased) * 140 };
    case "pop":
      return { ...plain, opacity: Math.min(eased, exit), scale: 0.82 + eased * 0.18 };
    case "blur-in":
      return { ...plain, opacity: Math.min(eased, exit), blur: (1 - eased) * 12 };
    case "wipe":
      return { ...plain, opacity: exit, reveal: eased };
    default:
      return plain;
  }
}

/** Inline CSS for the preview stage. */
export function motionToCss(state: MotionState): React.CSSProperties {
  return {
    opacity: state.opacity,
    transform: `translate(${state.translateX}px, ${state.translateY}px) scale(${state.scale})`,
    filter: state.blur > 0.01 ? `blur(${state.blur}px)` : undefined,
    clipPath:
      state.reveal < 0.999 ? `inset(0 ${Math.round((1 - state.reveal) * 100)}% 0 0)` : undefined,
    willChange: "transform, opacity",
  };
}

/**
 * The subset the FFmpeg renderer bakes in. Entrances become a fade plus an
 * optional offset, exits become a fade. `typewriter` and `wipe` degrade to a
 * fade in the exported file — the preview is the reference for those two.
 */
export function overlayMotion(preset: MotionKey): {
  fade: boolean;
  offsetX: number;
  offsetY: number;
  scaleFrom: number | null;
} {
  switch (preset) {
    case "none":
      return { fade: false, offsetX: 0, offsetY: 0, scaleFrom: null };
    case "fade-up":
    case "lower-third":
      return { fade: true, offsetX: 0, offsetY: 48, scaleFrom: null };
    case "fade-down":
      return { fade: true, offsetX: 0, offsetY: -48, scaleFrom: null };
    case "slide-left":
      return { fade: true, offsetX: 140, offsetY: 0, scaleFrom: null };
    case "slide-right":
      return { fade: true, offsetX: -140, offsetY: 0, scaleFrom: null };
    case "pop":
      return { fade: true, offsetX: 0, offsetY: 0, scaleFrom: 0.82 };
    default:
      return { fade: true, offsetX: 0, offsetY: 0, scaleFrom: null };
  }
}

/** Splits text into kinetic word beats, keeping punctuation attached. */
export function kineticWords(content: string): string[] {
  return content
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 24);
}
