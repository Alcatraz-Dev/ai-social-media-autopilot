import type { StudioCanvas, StudioElement, StudioTextStyle } from "@/lib/studio/types";

export interface SvgAsset {
  buffer: Buffer;
  mimeType: string;
}

const FONT_STACK: Record<StudioTextStyle["fontFamily"], string> = {
  // Server-side rasterisation uses system fonts. The DOM preview uses the
  // product fonts (Newsreader / Geist); exports pick the closest stack.
  sans: "Helvetica Neue, Helvetica, Arial, sans-serif",
  display: "Georgia, Times New Roman, Times, serif",
  mono: "Menlo, Monaco, Courier New, monospace",
};

const WIDTH_RATIO: Record<StudioTextStyle["fontFamily"], number> = {
  sans: 0.56,
  display: 0.52,
  mono: 0.6,
};

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Approximate rendered width; shared with the template verifier. */
export function measureTextWidth(
  value: string,
  fontSize: number,
  family: StudioTextStyle["fontFamily"],
  letterSpacing = 0,
): number {
  return value.length * (fontSize * WIDTH_RATIO[family] + letterSpacing);
}

export function wrapText(
  content: string,
  maxWidth: number,
  fontSize: number,
  family: StudioTextStyle["fontFamily"],
  letterSpacing = 0,
): string[] {
  const measure = (value: string) => measureTextWidth(value, fontSize, family, letterSpacing);
  const lines: string[] = [];
  for (const paragraph of content.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines.slice(0, 12);
}

function textElement(element: StudioElement): string {
  const style = element.text;
  if (!style) return "";
  const family = FONT_STACK[style.fontFamily];
  const size = style.fontSize;
  const pad = style.padding;
  const innerWidth = Math.max(20, element.width - pad * 2);
  const content = style.uppercase ? style.content.toUpperCase() : style.content;
  const lines = wrapText(content, innerWidth, size, style.fontFamily, style.letterSpacing);
  const lineHeight = size * style.lineHeight;

  const anchor = style.align === "center" ? "middle" : style.align === "right" ? "end" : "start";
  const x =
    style.align === "center"
      ? element.x + element.width / 2
      : style.align === "right"
        ? element.x + element.width - pad
        : element.x + pad;

  const blockHeight = lines.length * lineHeight + pad * 2;
  // The DOM preview centres the text block in its box, so the raster has to as
  // well. The chip and the baselines both derive from this one top edge —
  // otherwise a chip is centred while its text stays top-aligned and the label
  // hangs above its own background.
  const blockTop = element.y + Math.max(0, (element.height - blockHeight) / 2);
  const chip =
    style.background && style.background !== "transparent"
      ? `<rect x="${element.x + 4}" y="${blockTop}" width="${element.width - 8}" height="${blockHeight}" rx="14" fill="${escapeXml(style.background)}" />`
      : "";

  const tspans = lines
    .map((line, index) => {
      const dy = index === 0 ? 0 : lineHeight;
      return `<tspan x="${x}" dy="${index === 0 ? 0 : dy}">${escapeXml(line) || " "}</tspan>`;
    })
    .join("");

  return `${chip}<text x="${x}" y="${blockTop + pad + size * 0.86}" font-family="${family}" font-size="${size}" font-weight="${style.fontWeight}" fill="${escapeXml(style.color)}" text-anchor="${anchor}" letter-spacing="${style.letterSpacing}" ${style.italic ? 'font-style="italic"' : ""} xml:space="preserve">${tspans}</text>`;
}

function shapeElement(element: StudioElement): string {
  const shape = element.shape;
  if (!shape) return "";
  const stroke = shape.stroke
    ? `stroke="${escapeXml(shape.stroke)}" stroke-width="${shape.strokeWidth}"`
    : "";
  if (shape.type === "ellipse") {
    return `<ellipse cx="${element.x + element.width / 2}" cy="${element.y + element.height / 2}" rx="${element.width / 2}" ry="${element.height / 2}" fill="${escapeXml(shape.fill)}" ${stroke} />`;
  }
  if (shape.type === "line") {
    // A rule runs along its long axis. Drawing every line horizontally turned
    // the vertical edges of framed layouts into 4px dots, so orientation is
    // taken from the box and the stroke only sets the thickness.
    const thickness = Math.max(2, shape.strokeWidth || 4);
    if (element.height > element.width) {
      return `<rect x="${element.x}" y="${element.y}" width="${thickness}" height="${element.height}" fill="${escapeXml(shape.fill)}" />`;
    }
    return `<rect x="${element.x}" y="${element.y}" width="${element.width}" height="${thickness}" fill="${escapeXml(shape.fill)}" />`;
  }
  return `<rect x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" rx="${element.radius}" fill="${escapeXml(shape.fill)}" ${stroke} />`;
}

function imageElement(element: StudioElement, assets: Map<string, SvgAsset>): string {
  const asset = element.mediaId ? assets.get(element.mediaId) : null;
  const href = asset ? `data:${asset.mimeType};base64,${asset.buffer.toString("base64")}` : element.src;
  if (!href) {
    return `<rect x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" rx="${element.radius}" fill="#e6e1d6" />`;
  }
  const clipId = `clip-${element.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fit = element.fit === "contain" ? "xMidYMid meet" : "xMidYMid slice";
  return `<defs><clipPath id="${clipId}"><rect x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" rx="${element.radius}" /></clipPath></defs><image href="${href}" x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" preserveAspectRatio="${fit}" clip-path="url(#${clipId})" />`;
}

export interface RenderElementsOptions {
  canvas: StudioCanvas;
  assets: Map<string, SvgAsset>;
  /** Paint the canvas background (false for transparent overlay PNGs). */
  background?: boolean;
  /** 0 → 1 motion progress for entrance presets; omit for the final frame. */
  motionProgress?: number;
  /** Clip only the given ids, in document order. */
  only?: string[];
}

export function renderElementsSvg(
  elements: StudioElement[],
  options: RenderElementsOptions,
): string {
  const { canvas, assets } = options;
  const useMotion = typeof options.motionProgress === "number";
  const progress = options.motionProgress ?? 1;

  const body = elements
    .filter((element) => !element.hidden && (!options.only || options.only.includes(element.id)))
    .map((element) => {
      const inner =
        element.kind === "text"
          ? textElement(element)
          : element.kind === "shape"
            ? shapeElement(element)
            : imageElement(element, assets);
      if (!inner) return "";

      const opacity = Math.max(0, Math.min(1, element.opacity * (useMotion ? 0.02 + progress * 0.98 : 1)));
      const cx = element.x + element.width / 2;
      const cy = element.y + element.height / 2;
      const rotation = element.rotation ? ` rotate(${element.rotation} ${cx} ${cy})` : "";
      return `<g opacity="${opacity}" transform="translate(${cx} ${cy})${rotation} translate(${-cx} ${-cy})">${inner}</g>`;
    })
    .join("");

  const background =
    options.background === false
      ? ""
      : `<rect x="0" y="0" width="${canvas.width}" height="${canvas.height}" fill="${escapeXml(canvas.background)}" />`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">${background}${body}</svg>`;
}
