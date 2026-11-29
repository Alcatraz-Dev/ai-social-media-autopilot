/**
 * Verifies every studio template builds a valid, saveable, in-bounds document
 * at the canvas sizes the app actually offers.
 *
 *   npm run verify:studio
 *
 * This is the guard against the failure mode templates are prone to: a new
 * layout that looks fine at 1080x1350 but breaks the schema (font size or
 * radius out of range), hangs an element off the canvas at 9:16, or ships type
 * that clips or disappears into its background. Text checks live in
 * lib/studio/quality.ts so the editor can show the same warnings live.
 */
import {
  AD_TEMPLATES,
  IMAGE_TEMPLATES,
  VIDEO_TEMPLATES,
  adLayoutToVideo,
} from "@/lib/studio/template-catalog";
import { textIssues } from "@/lib/studio/quality";
import { studioDocumentSchema, type StudioCanvas, type StudioElement } from "@/lib/studio/types";

const BUSINESS = "Template Verification";

const CANVASES: StudioCanvas[] = [
  { width: 1080, height: 1080, background: "#ffffff" },
  { width: 1080, height: 1350, background: "#ffffff" },
  { width: 1080, height: 1920, background: "#ffffff" },
  { width: 1920, height: 1080, background: "#ffffff" },
  { width: 1500, height: 500, background: "#ffffff" },
];

const failures: string[] = [];
const notes: string[] = [];
let checked = 0;

function fail(label: string, message: string) {
  failures.push(`${label} — ${message}`);
}

function note(label: string, message: string) {
  notes.push(`${label} — ${message}`);
}

/**
 * Text is the part of a template that cannot be caught by geometry checks: a
 * box can be in bounds while its copy is clipped by the canvas, a single long
 * word can refuse to wrap, and light-on-light type is invisible rather than
 * invalid.
 */
function assertText(label: string, elements: StudioElement[], canvas: StudioCanvas) {
  for (const issue of textIssues(elements, canvas)) {
    if (issue.level === "error") fail(label, issue.message);
    else note(label, issue.message);
  }
}

function assertUniqueIds(label: string, ids: string[]) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) fail(label, `duplicate id "${id}"`);
    seen.add(id);
  }
}

function assertBounds(label: string, elements: StudioElement[], canvas: StudioCanvas) {
  const tolerance = 1;
  for (const element of elements) {
    const name = element.name || (element.text?.content ?? element.kind);
    if (element.x < -tolerance || element.y < -tolerance) {
      fail(label, `"${name}" starts outside the canvas (${element.x}, ${element.y})`);
    }
    if (element.x + element.width > canvas.width + tolerance) {
      fail(label, `"${name}" overflows the right edge (${element.x + element.width} > ${canvas.width})`);
    }
    if (element.y + element.height > canvas.height + tolerance) {
      fail(label, `"${name}" overflows the bottom edge (${element.y + element.height} > ${canvas.height})`);
    }
    if (element.width < 4 || element.height < 4) {
      fail(label, `"${name}" is smaller than the 4px minimum (${element.width}x${element.height})`);
    }
  }
}

function checkDocument(label: string, document: unknown) {
  checked += 1;
  const parsed = studioDocumentSchema.safeParse(document);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "document"}: ${issue.message}`)
      .join("; ");
    fail(label, `schema rejected the document — ${detail}`);
    return;
  }

  const value = parsed.data;
  if (value.kind === "image") {
    if (value.elements.length === 0) fail(label, "has no elements");
    assertUniqueIds(label, value.elements.map((element) => element.id));
    assertBounds(label, value.elements, value.canvas);
    assertText(label, value.elements, value.canvas);
    return;
  }

  if (value.clips.length === 0) fail(label, "has no clips");
  if (value.tracks.length === 0) fail(label, "has no tracks");
  assertUniqueIds(label, value.clips.map((clip) => clip.id));

  const trackIds = new Set(value.tracks.map((track) => track.id));
  for (const clip of value.clips) {
    if (!trackIds.has(clip.trackId)) {
      fail(label, `clip "${clip.text?.content ?? clip.id}" uses unknown track "${clip.trackId}"`);
    }
    if (clip.duration < 0.1) fail(label, `clip "${clip.id}" is shorter than 0.1s`);
    if (clip.start + clip.duration > value.duration + 0.05) {
      fail(
        label,
        `clip "${clip.text?.content ?? clip.id}" ends at ${(clip.start + clip.duration).toFixed(2)}s, after the ${value.duration}s document`,
      );
    }
  }
  assertBounds(label, value.clips, value.canvas);
  assertText(label, value.clips, value.canvas);
}

function assertUniqueTemplateIds(label: string, ids: string[]) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) fail(label, `duplicate template id "${id}"`);
    seen.add(id);
  }
}

assertUniqueTemplateIds("image templates", IMAGE_TEMPLATES.map((template) => template.id));
assertUniqueTemplateIds("ad templates", AD_TEMPLATES.map((template) => template.id));
assertUniqueTemplateIds("video templates", VIDEO_TEMPLATES.map((template) => template.id));

for (const template of VIDEO_TEMPLATES) {
  if (template.previewTime < 0 || template.previewTime > template.duration) {
    fail(`video/${template.id}`, `previewTime ${template.previewTime}s is outside the ${template.duration}s document`);
  }
}

for (const canvas of CANVASES) {
  const size = `${canvas.width}x${canvas.height}`;
  for (const template of IMAGE_TEMPLATES) {
    checkDocument(`image/${template.id}@${size}`, template.build({ canvas, businessName: BUSINESS }));
  }
  for (const template of AD_TEMPLATES) {
    const layout = template.build({ canvas, businessName: BUSINESS });
    checkDocument(`ad/${template.id}@${size}`, layout);
    // The same layout must also survive being replayed as a timed animation.
    checkDocument(`ad-video/${template.id}@${size}`, adLayoutToVideo(layout));
  }
  for (const template of VIDEO_TEMPLATES) {
    checkDocument(`video/${template.id}@${size}`, template.build({ canvas, businessName: BUSINESS }));
  }
}

if (notes.length > 0) {
  console.log(`\nℹ ${notes.length} layout note(s) — text taller than its box (renders, but overlaps):`);
  for (const entry of notes.slice(0, 8)) console.log(`  · ${entry}`);
  if (notes.length > 8) console.log(`  … ${notes.length - 8} more`);
}

if (failures.length > 0) {
  console.error(`\n✗ ${failures.length} problem(s) in ${checked} template documents:\n`);
  for (const failure of failures) console.error(`  · ${failure}`);
  console.error("");
  process.exit(1);
}

console.log(
  `✓ ${checked} template documents valid — ${IMAGE_TEMPLATES.length} image, ${AD_TEMPLATES.length} ad, ` +
    `${VIDEO_TEMPLATES.length} video templates across ${CANVASES.length} canvas sizes.`,
);
