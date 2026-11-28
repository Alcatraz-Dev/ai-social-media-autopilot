import "server-only";

import sharp from "sharp";
import { renderElementsSvg, type SvgAsset } from "@/lib/studio/svg";
import type { StudioImageDocument } from "@/lib/studio/types";

export interface RenderedImage {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: "image/png" | "image/jpeg";
  extension: "png" | "jpg";
}

export interface ImageExportSettings {
  format: "png" | "jpeg";
  quality: number;
  scale: number;
}

export const DEFAULT_IMAGE_SETTINGS: ImageExportSettings = {
  format: "png",
  quality: 90,
  scale: 1,
};

/**
 * Rasterises the composition with Sharp. This is a real export: the pixels come
 * from the same element model the editor edits, not from a screenshot.
 */
export async function renderImageDocument(
  doc: StudioImageDocument,
  assets: Map<string, SvgAsset>,
  settings: ImageExportSettings = DEFAULT_IMAGE_SETTINGS,
): Promise<RenderedImage> {
  const svg = renderElementsSvg(doc.elements, { canvas: doc.canvas, assets });
  // Density 72 keeps SVG user units 1:1 with pixels, so the export is exactly
  // the canvas size instead of a 2× raster.
  let pipeline = sharp(Buffer.from(svg), { density: 72 });
  if (settings.scale !== 1) {
    pipeline = pipeline.resize({
      width: Math.round(doc.canvas.width * settings.scale),
      height: Math.round(doc.canvas.height * settings.scale),
      fit: "fill",
    });
  }

  if (settings.format === "jpeg") {
    const buffer = await pipeline
      .flatten({ background: doc.canvas.background })
      .jpeg({ quality: Math.max(50, Math.min(100, settings.quality)), mozjpeg: true })
      .toBuffer();
    return {
      buffer,
      width: Math.round(doc.canvas.width * settings.scale),
      height: Math.round(doc.canvas.height * settings.scale),
      mimeType: "image/jpeg",
      extension: "jpg",
    };
  }

  const buffer = await pipeline.png({ compressionLevel: 9 }).toBuffer();
  return {
    buffer,
    width: Math.round(doc.canvas.width * settings.scale),
    height: Math.round(doc.canvas.height * settings.scale),
    mimeType: "image/png",
    extension: "png",
  };
}

/** Transparent full-frame PNG used as a video overlay input. */
export async function renderOverlayPng(
  element: Parameters<typeof renderElementsSvg>[0][number],
  canvas: { width: number; height: number; background: string },
  assets: Map<string, SvgAsset>,
): Promise<Buffer> {
  const svg = renderElementsSvg([element], { canvas, assets, background: false });
  return sharp(Buffer.from(svg), { density: 72 }).png().toBuffer();
}
