import { measureTextWidth, wrapText } from "@/lib/studio/svg";
import type { StudioCanvas, StudioDocument, StudioElement } from "@/lib/studio/types";

/**
 * Text checks shared by `npm run verify:studio` and the editor's live warnings.
 * They use the same wrap/measure maths as the renderer, because a layout can be
 * geometrically valid and still ship clipped type or invisible type.
 */

export type DesignIssueLevel = "error" | "note";

export interface DesignIssue {
  level: DesignIssueLevel;
  /** Element to select when the user clicks the warning. */
  elementId: string;
  message: string;
}

export function parseHex(value: string): [number, number, number] | null {
  const match = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;
  const hex =
    match[1].length === 3
      ? match[1]
          .split("")
          .map((char) => char + char)
          .join("")
      : match[1];
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

export function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number) => {
    const scaled = value / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(
  foreground: [number, number, number],
  background: [number, number, number],
): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [high, low] = a > b ? [a, b] : [b, a];
  return (high + 0.05) / (low + 0.05);
}

/** The fill a text element actually sits on, in paint order. */
export function backdropFor(
  elements: StudioElement[],
  index: number,
  canvas: StudioCanvas,
): string | null {
  const element = elements[index];
  const own = element.text?.background;
  if (own && own !== "transparent") return own;

  const cx = element.x + element.width / 2;
  const cy = element.y + element.height / 2;
  let backdrop: string | null = canvas.background;
  for (let i = 0; i < index; i += 1) {
    const candidate = elements[i];
    if (candidate.hidden) continue;
    const contains =
      cx >= candidate.x &&
      cx <= candidate.x + candidate.width &&
      cy >= candidate.y &&
      cy <= candidate.y + candidate.height;
    if (!contains) continue;
    // An image's average colour is unknowable here, so skip rather than guess.
    if (candidate.kind === "image") return null;
    if (candidate.kind === "shape" && candidate.shape) backdrop = candidate.shape.fill;
  }
  return backdrop;
}

export interface TextIssueOptions {
  /** Skip colour checks when paint order is not the element order. */
  contrast?: boolean;
}

export function textIssues(
  elements: StudioElement[],
  canvas: StudioCanvas,
  options: TextIssueOptions = {},
): DesignIssue[] {
  const checkContrast = options.contrast ?? true;
  const issues: DesignIssue[] = [];

  elements.forEach((element, index) => {
    const style = element.text;
    if (!style || element.hidden) return;
    const name = style.content.slice(0, 32) || element.id;
    const push = (level: DesignIssueLevel, message: string) =>
      issues.push({ level, elementId: element.id, message });

    const pad = style.padding;
    const innerWidth = Math.max(20, element.width - pad * 2);
    const content = style.uppercase ? style.content.toUpperCase() : style.content;
    const lines = wrapText(content, innerWidth, style.fontSize, style.fontFamily, style.letterSpacing);
    const blockHeight = lines.length * style.fontSize * style.lineHeight + pad * 2;
    const blockTop = element.y + Math.max(0, (element.height - blockHeight) / 2);

    if (blockHeight > element.height + 1) {
      push(
        "note",
        `"${name}" is ${Math.round(blockHeight)}px tall in a ${Math.round(element.height)}px box — it renders, but overlaps`,
      );
    }
    if (blockTop < -1) {
      push("error", `"${name}" is clipped at the top (${blockTop.toFixed(0)}px)`);
    }
    if (blockTop + blockHeight > canvas.height + 1) {
      push(
        "error",
        `"${name}" is clipped at the bottom (${(blockTop + blockHeight).toFixed(0)}px of ${canvas.height}px)`,
      );
    }
    for (const word of content.split(/\s+/).filter(Boolean)) {
      if (measureTextWidth(word, style.fontSize, style.fontFamily, style.letterSpacing) > innerWidth + 1) {
        push(
          "error",
          `"${name}" has a word wider than its ${Math.round(innerWidth)}px text box — it cannot wrap`,
        );
        break;
      }
    }

    if (!checkContrast || element.opacity < 0.95) return;
    const backdrop = backdropFor(elements, index, canvas);
    if (!backdrop) return;
    const foreground = parseHex(style.color);
    const background = parseHex(backdrop);
    if (!foreground || !background) return;
    const ratio = contrastRatio(foreground, background);
    if (ratio < 3) {
      push(
        "error",
        `"${name}" has ${ratio.toFixed(2)}:1 contrast on ${backdrop} (needs 3:1)`,
      );
    }
  });

  return issues;
}

/** Checks whatever is on the canvas right now — warnings, never a blocker. */
export function documentIssues(document: StudioDocument): DesignIssue[] {
  if (document.kind === "image") return textIssues(document.elements, document.canvas);
  // Clip order is not paint order on a timeline, so a guessed backdrop would be
  // a guess at the wrong layer. Geometry and wrapping still apply.
  return textIssues(
    document.clips.filter((clip) => clip.type !== "audio"),
    document.canvas,
    { contrast: false },
  );
}
