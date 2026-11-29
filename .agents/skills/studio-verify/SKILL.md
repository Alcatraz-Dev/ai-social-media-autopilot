---
name: studio-verify
description: Verification loop for studio templates, documents, previews and media handling — run the document checks, typecheck, lint and build, then confirm previews and delete behave. Use after changing lib/studio/templates.ts, the document schema, the studio editors, the media panel or export rendering.
---

# Verifying studio work

Templates and documents fail silently: a bad font size is rejected only when the
project is saved, an off-canvas element is only visible at one aspect ratio, and
a broken preview looks like styling. Verify in this order.

## 1. Document checks (fastest signal)

```bash
npm run verify:studio
```

Builds every image, ad and video template at 1080×1080, 1080×1350, 1080×1920,
1920×1080 and 1500×500, then asserts:

- the document passes `studioDocumentSchema` (font 8–400, radius 0–500,
  letterSpacing ≤ 40, text ≤ 400 chars, clip/track limits);
- element ids are unique and the list is non-empty;
- every element is inside the canvas;
- every clip references a real track and ends within `document.duration`;
- template ids are unique and each video `previewTime` is inside the duration.

On failure the output names the template, canvas and offending element. Fix the
template — do not widen the schema or add tolerance.

## 2. Look at the layouts

```bash
npm run preview:studio
```

Renders contact sheets to `.data/template-previews/` using the real export
pipeline (`svg.ts` → Sharp): `image-templates.png`, `ad-templates.png` and
`video-templates.png` (the still at each `previewTime`). Geometry can be valid
and still look wrong — overlapping text, a chip that swallows its own label, a
portrait layout that only works square. Check for:

- one clear focal point and an obvious reading order at thumbnail size;
- no collisions between a shape/chip and the text that sits on it;
- contrast holds for the smallest text;
- the layout still makes sense as a 4:3-ish thumbnail.

## 3. Types and lint

```bash
npx tsc --noEmit
npm run lint
```

`tsc` catches the common wiring break: a new required prop (`businessName`) on
`VideoEditor`, an icon import that does not exist, `StudioVideoClip[]` passed
where `StudioElement[]` is expected.

## 4. Build

```bash
npm run build
```

Only needed when routes, server actions or client/server boundaries changed.
`deleteMediaAsset` in `app/dashboard/actions/media.ts` is a server action called
from a client component; a build confirms the boundary is legal.

## 5. Behaviour checklist (what the automated checks cannot see)

- [ ] Templates tab previews render the real document, matching the layout you
      get after clicking (no mock thumbnails).
- [ ] Applying a template replaces the composition, sets the background colour,
      and is undoable with ⌘Z.
- [ ] Deleting a file in the media panel asks for confirmation, removes the
      thumbnail from every studio panel, and leaves compositions that referenced
      it intact otherwise (the image element simply loses its source).
- [ ] The media library page still deletes through `ConfirmForm`.
- [ ] Ad creator layout tab is disabled for the video format with a clear reason.

## 6. When a check cannot run

Say so. A missing `AI_API_KEY` makes the concept generation untestable, not
broken; the blank-document and template paths must still work. Never report an
unrun check as a pass.
