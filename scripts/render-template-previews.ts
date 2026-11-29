/**
 * Renders every studio template to a contact sheet so the layouts can be
 * reviewed as pixels, not as geometry.
 *
 *   npm run preview:studio
 *
 * Output lands in `.data/template-previews/` (gitignored, same place uploads
 * live). Image and ad templates are rendered at their real export pipeline
 * (SVG → Sharp); video templates are rendered as the still at their declared
 * `previewTime`.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { OverlayOptions } from "sharp";
import { AD_TEMPLATES, IMAGE_TEMPLATES, VIDEO_TEMPLATES } from "@/lib/studio/template-catalog";
import { renderElementsSvg } from "@/lib/studio/svg";
import type { StudioCanvas, StudioElement } from "@/lib/studio/types";

const OUT_DIR = path.join(process.cwd(), ".data", "template-previews");
const BUSINESS = "Northlight Studio";

interface Preview {
  id: string;
  canvas: StudioCanvas;
  elements: StudioElement[];
}

async function renderStill(canvas: StudioCanvas, elements: StudioElement[]) {
  const svg = renderElementsSvg(elements, { canvas, assets: new Map() });
  return sharp(Buffer.from(svg), { density: 72 }).png().toBuffer();
}

async function contactSheet(items: Preview[], file: string) {
  const CELL_W = 300;
  const CELL_H = 330;
  const COLS = 4;
  const GAP = 14;
  const PAD = 20;
  const rows = Math.ceil(items.length / COLS);
  const width = PAD * 2 + COLS * CELL_W + (COLS - 1) * GAP;
  const height = PAD * 2 + rows * CELL_H + (rows - 1) * GAP;

  const composites: OverlayOptions[] = [];
  for (const [index, item] of items.entries()) {
    const png = await renderStill(item.canvas, item.elements);
    const fitted = await sharp(png)
      .resize({ width: CELL_W - 24, height: CELL_H - 24, fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    const meta = await sharp(fitted).metadata();
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    composites.push({
      input: fitted,
      left: PAD + col * (CELL_W + GAP) + Math.round((CELL_W - (meta.width ?? 0)) / 2),
      top: PAD + row * (CELL_H + GAP) + Math.round((CELL_H - (meta.height ?? 0)) / 2),
    });
  }

  const sheet = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 234, g: 229, b: 218, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toBuffer();

  const target = path.join(OUT_DIR, file);
  await writeFile(target, sheet);
  console.log(`  ${file} — ${items.map((item) => item.id).join(", ")}`);
  return target;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const imageCanvas: StudioCanvas = { width: 1080, height: 1350, background: "#f6f2ea" };
  const adCanvas: StudioCanvas = { width: 1080, height: 1350, background: "#f6f2ea" };
  const videoCanvas: StudioCanvas = { width: 1080, height: 1920, background: "#101014" };

  const imagePreviews: Preview[] = IMAGE_TEMPLATES.map((template) => {
    const doc = template.build({ canvas: imageCanvas, businessName: BUSINESS });
    return { id: template.id, canvas: doc.canvas, elements: doc.elements };
  });

  const adPreviews: Preview[] = AD_TEMPLATES.map((template) => {
    const doc = template.build({ canvas: adCanvas, businessName: BUSINESS });
    return { id: template.id, canvas: doc.canvas, elements: doc.elements };
  });

  const videoPreviews: Preview[] = VIDEO_TEMPLATES.map((template) => {
    const doc = template.build({ canvas: videoCanvas, businessName: BUSINESS });
    const active = doc.clips.filter(
      (clip) =>
        template.previewTime >= clip.start && template.previewTime <= clip.start + clip.duration,
    );
    return { id: template.id, canvas: doc.canvas, elements: active };
  });

  console.log(`Rendering template previews to ${path.relative(process.cwd(), OUT_DIR)}/`);
  await contactSheet(imagePreviews, "image-templates.png");
  await contactSheet(adPreviews, "ad-templates.png");
  await contactSheet(videoPreviews, "video-templates.png");
  console.log("Done.");
}

void main();
