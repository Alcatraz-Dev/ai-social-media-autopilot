# SchedulAl — Design Authority

This document is the visual and interaction authority for SchedulAl. Installed design skills
(UI UX Pro Max, Impeccable, Emil Kowalski design engineering, Anthropic frontend design) inform
craft; where they conflict with this file, this file wins.

## 1. Visual identity

SchedulAl is an **editorial console**: the calm of a well-set publication, the density of a
control room. Not a generic AI dashboard.

- **One accent.** Iris (`oklch(0.52 0.17 285)`) marks focus, active navigation, and AI actions.
  Everything else is ink, paper, and hairline rules.
- **A serif voice.** Page titles and section headers use Newsreader (optical sizing on, italic
  reserved for emphasis). Interface copy is Geist. Numbers are tabular.
- **Hairlines over shadows.** Surfaces are separated by 1px rules at ~10% ink, not floating cards.
- **Structure is visible.** Section labels in small caps, generous margins, and a faint 32px grid
  on hero surfaces. Empty space is deliberate, never accidental.
- **No glassmorphism, no neon, no emoji icons, no decorative gradients.** The only gradient is a
  subtle paper wash on the marketing hero.

## 2. Color system

Tokens live in `app/globals.css` and are consumed through Tailwind/shadcn token names.

| Token | Role |
| --- | --- |
| `--background` | Warm paper (light) / deep ink (dark) |
| `--card` | Raised surface, always 1 step from background |
| `--foreground` / `--muted-foreground` | Ink and secondary ink |
| `--border` | Hairline rule |
| `--primary` | Ink button (near-black light, near-white dark) |
| `--accent-soft` / `--accent-ink` | Iris tint and readable iris text |
| `--success-*`, `--warn-*`, `--danger-*` | Status tints, always paired soft/ink |

Status must never rely on color alone: badges carry a label, and chart series are labelled.

## 3. Typography

- Display: Newsreader 400/500 (italic for emphasis), tracking -0.02em, for `h1`–`h3` and
  `.page-title`. Optical sizing stays on so headlines and dialog titles each use the right cut.
- UI: Geist 400/500/600, 15px base, 13px controls, 11px small caps labels.
- Numbers: `font-variant-numeric: tabular-nums` in all metrics.
- Line length: body copy capped at ~68ch; previews mirror platform behavior, not our grid.
- Scale: 11 / 12 / 13 / 15 / 17 / 20 / 28 / 36 / 52 px. No arbitrary one-off sizes.

## 4. Spacing and layout

- 4px base; component padding 12/16/20/24; section gaps 24/32/48.
- Authenticated content max width 1440px, gutters 24px (32px ≥1280).
- Grid: 12 columns; dense tables and lists align to a shared left edge.
- Sidebar 248px expanded, 64px collapsed; content never shifts horizontally on collapse.
- Breakpoints: mobile <768, tablet 768–1024, desktop >1024. Every page is usable at 375px.

## 5. Component rules

- shadcn/ui primitives from `components/ui` are the foundation; product components compose them
  and may restyle but keep their accessibility behavior.
- Buttons: one primary action per view. Secondary is outline; destructive is a text-danger
  treatment and always paired with confirmation.
- Inputs: 32px height, hairline border, iris focus ring, inline error text below.
- Cards: `rounded-xl`, `ring-1 ring-foreground/10`, 16px padding; no nested cards.
- Tables/lists: row hover tint at 4%, selected row uses `--accent-soft`.
- Badges: pill, 5px height unit, 11px text, soft status tokens.
- Platform identity uses real platform marks (lucide equivalents), never colored circles alone.

## 6. Navigation

- Left rail with grouped sections: Overview, Create, Engage, Measure, Library.
- Active item: iris text, tinted background, 2px left marker.
- Collapsible with state persisted in a cookie; icon-only mode uses tooltips.
- Mobile: off-canvas drawer via sheet, top bar retains title and primary action.
- Command palette (`⌘K` / `Ctrl+K`) searches destinations and actions; it never pretends to
  search data it has not been given.
- Notification center shows real persisted notifications only; unread count is a fact.

## 7. Interaction patterns

- Destructive actions confirm with a dialog that names the object.
- Long-running actions show inline progress states and disable the trigger.
- Every mutation reports its real outcome — success, provider rejection, or missing configuration.
  No optimistic "published" states.
- Forms validate on submit with server-side Zod schemas; errors appear next to the field summary.

## 8. Motion

- 120–200ms, `ease-out` for entrances, `ease-in` for exits.
- Motion only for state change: drawer, dialog, palette, sidebar, drag-and-drop, preview swap.
- No animation on hover for table rows beyond a 120ms color change.
- Honor `prefers-reduced-motion` globally (enforced in CSS).
- Never animate numbers or charts on load in a way that delays reading.

## 9. Accessibility

- Contrast ≥ 4.5:1 for text, ≥ 3:1 for UI borders and focus rings in both themes.
- Full keyboard operation: skip link, visible focus, Escape closes overlays, focus returns to the
  trigger.
- Icons always have an accessible name; decorative icons are `aria-hidden`.
- Live regions announce toast and inline async results.
- Drag-and-drop always has a keyboard/button alternative (move date controls).

## 10. Quality bar

A screen is finished when: it has a real empty state, a loading state, an error state, works at
375px and 1440px, has no clipped text, uses tokens only, and every control does something real.
Compilation is not verification.
