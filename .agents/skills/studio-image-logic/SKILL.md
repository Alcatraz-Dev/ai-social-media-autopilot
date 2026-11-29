---
name: studio-image-logic
description: Composition logic for the post studio, AI ad creator and static templates — hierarchy, grid, type scale, contrast, platform specs and honest ad frameworks. Use when adding or reviewing image templates, ad concepts or generated compositions, or when a graphic "looks off" but the problem is layout rather than content.
---

# Studio image + ad composition logic

The document model is `StudioImageDocument` (`lib/studio/types.ts`): a canvas
plus absolutely positioned elements with explicit `x/y/width/height`. There is
no auto-layout engine, so every rule below has to be true of the coordinates a
template emits.

## Before composing: one decision

Write down the single thing the viewer should take away. If two lines compete
for that role, delete one. Most weak graphics are two focal points, not bad
colour.

## Grid

- Side margins are 8% of canvas width (`0.08`), top/bottom 10%.
- Keep live text inside the central 80%: platform UI covers the edges on 9:16.
- Shared left edge for stacked elements. A left-aligned block that drifts by
  20px reads as a mistake, not a style.
- Full-bleed shapes are only for genuine colour blocks (split layouts), never
  as decoration behind text that needs contrast.

## Type scale (fractions of canvas width)

| Role | Size | Weight | Notes |
| --- | --- | --- | --- |
| Display headline | 0.07–0.10 | 500 | display family, `letterSpacing` ≈ -0.002 × width |
| Secondary line | 0.032–0.038 | 400–500 | sans, lineHeight 1.3–1.45 |
| Eyebrow | 0.028–0.032 | 600 | uppercase, letterSpacing ≈ 0.002 × width |
| Attribution | 0.024–0.03 | 500–600 | name then role, never a job title alone |
| CTA chip | 0.032–0.038 | 600 | padding ≈ 0.024 × width, radius pill |

One display size per composition. A second headline at 80% of the first looks
like a mistake; either match it or drop to the secondary scale.

## Copy budget

- Headline ≤ 6 words, one claim.
- Sub-line ≤ 14 words, it explains the headline and adds nothing new.
- One CTA, verb + object ("See the details"), never two asks.
- No filler: *elevate, unlock, game-changer, revolutionary*. Name the object,
  the customer or the outcome instead.

## Colour

Three roles only: ink, paper, one accent. Ink on paper must clear 4.5:1; white
on `#5b52c9` is fine at display sizes but not for 11px body copy. A chip behind
text is the correct fix when the background image is unknown.

## Layout archetypes (see `AD_TEMPLATES`)

| Objective | Layout | Structure |
| --- | --- | --- |
| Sales | offer card | eyebrow → offer → what's included → CTA |
| Awareness | bold claim | one huge sentence → single CTA |
| Consideration | feature rows / before-after | three reasons each with a proof line, or split proof |
| Retention | testimonial | quote → name/role → CTA |
| Launch | announcement / event card | what's new → why different → when → CTA |
| Trust | proof stack | number/rating → real quote → source → CTA |

The template gives structure; the AI or the person fills it. A layout is a
starting point, never a lock — every element stays editable.

## The template catalog (`lib/studio/template-catalog.ts`)

A template is a **layout family × colour theme**, not a hand-drawn one-off.
`IMAGE_TEMPLATES` is the 12 essentials plus 40 posts, 25 carousel, 25 story,
50 image-ad, 25 product and 20 seasonal layouts. `VIDEO_TEMPLATES` is the 6
essentials plus 30 video ads and 30 motion templates. `AD_TEMPLATES` reuses the
50 ad layouts with an objective attached.

Rules for adding a family:

- Author the composition once against the `Theme` roles (`bg`, `ink`, `soft`,
  `accent`, `onAccent`, `panel`, `onPanel`) and let themes carry the variety.
  Never hardcode a hex inside a family.
- Repeat families (`car-point`) take `beat`, so one builder produces the three
  point slides. The number on a point slide is its deck position (`beat + 2`),
  not its index among the points.
- A bar or pill filled with `theme.ink` takes `theme.bg` as its text colour, in
  light *and* dark themes. `theme.dark ? a : b` in that spot is a bug: the dark
  branch lands light-on-light and the verifier rejects it at 1:1.
- No dingbats. The render font has no `→` or `★` — those come out as `--` or
  blank. Write "Swipe for more" and "5 / 5"; quotes, dashes and `·` are safe.
- A carousel template can build its whole set (`carouselSlides()`): cover,
  three points, close — five sibling projects, because the document model has
  one canvas per project and no hidden deck state.

Saving templates and recents is a browser preference
(`lib/studio/template-usage.ts`, localStorage), never stored in the document,
the project row or the database.

## Honesty rules

- Never invent a statistic, price, rating, review or customer name. Template
  copy is written as a placeholder ("Replace “40” with the figure you can
  actually back up") on purpose.
- A quote needs permission; a before/after needs identical framing and
  lighting on both sides.
- If the brief is thin, compose a smaller honest graphic.

## Checklist before shipping a template

1. One focal point; reading order is obvious at thumbnail size.
2. Every element inside the canvas at 1080×1080, 1080×1350, 1080×1920,
   1920×1080 and 1500×500.
3. Type sizes and radii inside the schema limits (font 8–400, radius 0–500).
4. Contrast checked for the smallest text, not the headline.
5. Copy passes the budget and contains no invented specifics.
6. Background colour applied with the layers (the template owns its palette).
7. `npm run verify:studio` passes.
