---
name: studio-motion-logic
description: Motion and timing logic for the video studio's graphic templates — beat length, entrance curves, motion-key choice, safe zones and preview/render parity. Use when adding video templates, choosing a motion preset, planning kinetic type or lower thirds, or fixing timing that feels rushed, lifeless or out of sync with the export.
---

# Studio motion + timing logic

Video templates are `StudioVideoDocument`s: a duration, tracks and clips with
`start`, `duration` and a `motion` key. `lib/studio/motion.ts` is the single
source of truth — the DOM preview and the FFmpeg render both read it.

## Motion key semantics

| Key | Use for | Behaviour |
| --- | --- | --- |
| `none` | holds, backdrops, calm layouts | still |
| `fade` | subtitles, attributions | opacity in, fades out over last 0.25s |
| `fade-up` / `fade-down` | titles, entrances | 48px offset into place |
| `slide-left` / `slide-right` | highlight lines | 140px offset into place |
| `pop` | CTA, numbers | 0.82 → 1 scale |
| `blur-in` | single hero title | 12px blur resolving |
| `wipe` | bars, tape sweeps | clip-path reveal left → right |
| `typewriter` | one hero line read aloud | reveals characters |
| `kinetic` | one word-led statement | word-beat rhythm |
| `lower-third` | name/role, context | bar slides up and holds |

**Render parity:** `typewriter`, `kinetic` and `wipe` degrade to a fade in the
exported MP4 (`overlayMotion()`); the preview is the reference for those three.
Never make a template depend on character timing for its meaning — if the copy
only makes sense mid-type, it will read wrong in the export.

## Timing

- Entrance is 0.55s for most keys, up to 0.9s for typewriter/kinetic.
- Beat holds: 1.6–3.5s. Under 1.6s a line cannot be read; over 3.5s the edit
  stalls.
- Leave ≥ 0.3s of clean frame between two text clips. Overlapping windows force
  the viewer to choose and read neither.
- Hook at 0.2–1.2s. CTA in the final 2–2.4s and held to the end.
- Total duration: 8–12s for a text-led promo, 6s for a title card, 15s max
  unless the brief is a story.
- The last clip must end at or before `document.duration`; the verifier checks
  this because an overrun clip silently disappears at export.

## Structure of a text-led short

1. **Hook** (0–2.6s) — one claim, display size, `fade-up` or `kinetic`.
2. **Beat 1–3** (2.6–9s) — each one idea, alternating position (centre /
   lower-third) so the frame re-composes rather than stacking.
3. **CTA** (last 2.2s) — verb + object, `pop`, highest contrast on screen.
4. **Brand mark** — small, held throughout or beside the CTA. Never the opening
   frame.

## Choreography rules

- One hero motion per sequence: if the hook is kinetic, the beats are fades.
- Move one axis at a time. `slide-left` plus `fade-down` on the same element
  is not a style, it is noise.
- Stagger related elements by 0.15–0.25s, not 0.
- A backdrop colour belongs to `canvas.background`, not to a full-bleed shape
  clip — a shape clip covers footage the user adds later.
- Safe zones: 8% side margins, 14% top and 18% bottom on 9:16 (platform UI).
- Text on footage: use a chip role (`lower-third`, `caption`, `cta`) rather
  than raw display type, because contrast is unknown.

## Checklist before shipping a video template

1. `previewTime` sits inside a beat that actually has a clip, not in a gap.
2. Every clip start + duration ≤ document duration.
3. Beat copy fits one or two lines at 9:16 (≤ 8 words) and is still legible at
   16:9.
4. One hero motion; everything else is quieter than it.
5. Colour works on the declared `background` and has a contrast fallback.
6. `npm run verify:studio` passes for all five canvas sizes.
