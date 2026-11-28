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
