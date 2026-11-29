# SchedulAI — installed agent skills

Inventory of the Agent Skills installed for the creative-studio expansion. Full
instructions live in each skill's own `SKILL.md`; they are not duplicated here.

Installed with the official CLI (`npx skills add <owner/repo> --skill <name>`),
into `.agents/skills/` (the directory this repo already uses for shared skills).

| Skill | Source | Category | Purpose | Path | Why selected |
| --- | --- | --- | --- | --- | --- |
| `remotion-best-practices` | `remotion-dev/skills` | Motion / video | Router across the official Remotion skills | `.agents/skills/remotion-best-practices` | Official Remotion guidance; ~940k installs; the reference for video-as-React |
| `remotion-markup` | `remotion-dev/skills` | Motion / video | Composition, animation, typography, timing, media markup | `.agents/skills/remotion-markup` | Used to design frame-accurate title/kinetic-type timing |
| `remotion-captions` | `remotion-dev/skills` | Captions | Animated, word-level subtitle patterns | `.agents/skills/remotion-captions` | Informs the caption/subtitle track design |
| `remotion-render` | `remotion-dev/skills` | Rendering | Render video/stills, export timelines | `.agents/skills/remotion-render` | Render-contract reference before choosing FFmpeg server-side |
| `remotion-create` | `remotion-dev/skills` | Rendering | Scaffold compositions from a brief | `.agents/skills/remotion-create` | Template/instancing patterns for motion presets |
| `remotion-multimedia` | `remotion-dev/skills` | Rendering | Mediabunny media inspection | `.agents/skills/remotion-multimedia` | Media metadata conventions |
| `remotion-saas` | `remotion-dev/skills` | Frontend | Embedding a video renderer in a SaaS app | `.agents/skills/remotion-saas` | Evaluated for the export architecture; FFmpeg chosen instead |
| `remotion-studio` | `remotion-dev/skills` | Frontend | Preview/scrub UI patterns | `.agents/skills/remotion-studio` | Timeline + scrubber interaction reference |
| `video-editing-router` | `iamaanahmad/agents-video-editing-skills` | Video | Picks the right route for an edit request | `.agents/skills/video-editing-router` | MIT, agent-agnostic, operational (not marketing) guidance |
| `ffmpeg-essentials` | `iamaanahmad/agents-video-editing-skills` | Video processing | Trim, join, resize, overlays, fades, troubleshooting | `.agents/skills/ffmpeg-essentials` | Directly drives `lib/studio/render-video.ts` |
| `platform-export` | `iamaanahmad/agents-video-editing-skills` | Export | Per-platform encode presets and checks | `.agents/skills/platform-export` | Export presets per network |
| `captions-subtitles` | `iamaanahmad/agents-video-editing-skills` | Captions | SRT/ASS, burned-in and highlighted captions | `.agents/skills/captions-subtitles` | Subtitle/caption track model |
| `vertical-shorts` | `iamaanahmad/agents-video-editing-skills` | Video | 9:16 reframing, safe zones, hooks | `.agents/skills/vertical-shorts` | Drives the "make it a Reel" AI operation |
| `video-qa` | `iamaanahmad/agents-video-editing-skills` | Verification | Probe and verify a render before delivery | `.agents/skills/video-qa` | Export verification steps |
| `video-planning` | `iamaanahmad/agents-video-editing-skills` | AI workflow | Brief, script, scene list, frame math | `.agents/skills/video-planning` | Prompt/plan structure for the AI assistant |
| `web-design-guidelines` | `vercel-labs/agent-skills` | UI review | Web interface guidelines compliance review | `.agents/skills/web-design-guidelines` | Official Vercel review checklist; used for the final UI audit |
| `composio` (pre-existing) | `ComposioHQ/composio` | Integration | Tool/action reference for connected accounts | `.agents/skills/composio` | Already present; publishing integration |
| `image` | `coreyhaines31/marketingskills` | Image / ads | Model choice, prompt anatomy, platform specs, optimization and the common-mistakes list for marketing images | `.agents/skills/image` | 102K installs, 61.9K★ repo, passes Gen/Socket/Snyk audits; its prompt anatomy and platform table back the ad-concept prompt rules |
| `studio-image-logic` | this repo | Composition | Hierarchy, grid, type scale, contrast, platform specs, ad frameworks and the honesty rules for static templates | `.agents/skills/studio-image-logic` | The studio has no auto-layout, so this is the only written spec for what a good `StudioImageDocument` is |
| `studio-motion-logic` | this repo | Motion | Beat timing, motion-key semantics, choreography and preview/export parity for video templates | `.agents/skills/studio-motion-logic` | Encodes the limits of `lib/studio/motion.ts` so new templates do not depend on motion the FFmpeg render degrades |
| `studio-verify` | this repo | Verification | The check order for templates, documents, previews and media delete | `.agents/skills/studio-verify` | Pairs with `npm run verify:studio`; makes the automated checks and the manual gaps explicit |

### Video, ads and design — library expansion

| Skill | Source | Category | Why selected |
| --- | --- | --- | --- |
| `saas-animation` | local `.skill` archive (vendored) | Motion / video | Storyboard-first SaaS and product animation: one continuous camera, shape-morph transitions, real UI in 3D, puppet 2D, Blender product shots, sound design, render scripts. The reference for choreographing `VIDEO_TEMPLATES` beats |
| `image-prompt` | `social-media-skills/skills` | Image | Image brief + model router behind the ad and post art direction |
| `design-and-templates` | `social-media-skills/skills` | Design | Brand kit + reusable template-system thinking; the catalog is built as families × themes because of it |
| `quote-cards-and-text-graphics` | `social-media-skills/skills` | Design | Quote and stat card craft; backs the editorial post families |
| `infographic-and-data-viz` | `social-media-skills/skills` | Design | Chart and figure rules for the data-led layouts |
| `carousel-writer` | `social-media-skills/skills` | Copy / format | Slide sequencing for the 25 carousel templates |
| `story-writer` | `social-media-skills/skills` | Copy / format | Story frames + sticker logic for the 25 story templates |
| `reels-script` | `social-media-skills/skills` | Video | Reels beat structure and sound-off rules |
| `short-form-video-script` | `social-media-skills/skills` | Video | Platform-agnostic short-form scripting craft |
| `tiktok-script` | `social-media-skills/skills` | Video | TikTok hook/completion conventions for the 9:16 templates |
| `seasonal-and-moment-marketing` | `social-media-skills/skills` | Strategy | Which moments deserve a template, and which to skip |
| `thumbnail-design` | `social-media-skills/skills` | Design | Mobile-legible thumbnails; backs the 16:9 video layouts |
| `ad-creative-testing` | `vargHQ/skills` | Ads | Ad variant and testing structure for the 50 ad layouts |
| `kinetic-type-art` | `vargHQ/skills` | Motion | Kinetic typography timing |
| `title-design` | `vargHQ/skills` | Motion | Title card composition |
| `transition-craft` | `vargHQ/skills` | Motion | Transition vocabulary used by the motion-graphics families |
| `caption-styles` | `vargHQ/skills` | Captions | Burned-in caption styling |
| `social-overlays` | `vargHQ/skills` | Motion | Platform overlay and safe-zone references |
| `motion-formats` | `vargHQ/skills` | Motion | Motion-graphic format patterns |
| `product-video-hooks` | `vargHQ/skills` | Ads | Product-first openings for the product templates |
| `remotion-elements` | `remotion-dev/skills` | Motion | Primitive motion components as a timing reference |
| `remotion-docs` | `remotion-dev/skills` | Motion | API lookup while modelling motion presets |

`saas-animation` is vendored into `.agents/skills/saas-animation/` from the
user's local `.skill` archive (a zip with `SKILL.md`, `references/`,
`scripts/` and `templates/`), so it is versioned with this repo rather than
resolved from GitHub. The rest were installed with
`npx skills add <repo> -s <skill> …` and are recorded in `skills-lock.json`.

## Evaluated and deliberately not installed

| Candidate | Reason |
| --- | --- |
| `iart-ai/motion-skills` | Hub repo contains no `SKILL.md` at the root (CLI reports "No valid skills found"); packs are separate repos, and the packs duplicated the Remotion coverage |
| `editframe/skills` (`editor-gui`, `composition`) | Instructions are specific to Editframe's paid runtime web components (`<ef-*>`), which would introduce an unrelated dependency and conflict with this app's React/FFmpeg architecture |
| `reactvideoeditor/...` (`rve-sdk`) | Requires a paid private npm registry token |
| `ui-ux-pro-max`, `impeccable`, `emil-design-eng`, `frontend-design` | Already available to the session; re-installing would duplicate instructions. `DESIGN.md` remains the design authority for this product |
| `sumitj89/...@designer-fabric-canvas`, `elohmeier/skills@fabric` | 1–10 installs, unmaintained and unverified; not trustworthy enough to drive editor architecture |

## Usage rule

`DESIGN.md` is the source of truth for SchedulAI's visual identity. Skills
inform craft; where a skill's aesthetic defaults conflict with `DESIGN.md`, the
project document wins.

The three `studio-*` skills are authored in this repository rather than pulled
from a third-party catalog: they describe this app's document model, motion
presets and verification script, so they stay correct as those files change.
Community skill repos are only installed after review (`npx skills add`), never
automatically. Installed from GitHub so far: `image`
(`coreyhaines31/marketingskills`), reviewed for audit status and fit before
installation.
