# Studio refinement plan v01

19 November 2026. Build plan for Track 1 of the night-studio direction: a living robot, holographic assistant UI and a night look for today's room. Coordinator: Claude through Orca. Workers: Claude for every lane this week.

## Decisions

Owen, 19 November 2026:

> "I really like the look of the darker night studio, cyan hologram, finished room. yes raise the limit. just use all claude workers this time, usage on codex is finished for the week."

| Choice | Decision |
|---|---|
| Room mood | **B, night studio**: darker, screen-lit, warm amber LED strips and wall lights, deep blue-black shadows, light haze ([02](direction-v01/02-room-b-night-studio.jpg)) |
| Hologram colour | **Cyan-teal**. The robot's porcelain, brass and amber eyes stay warm ([05](direction-v01/05-assistant-sources-cyan.jpg)) |
| Lighting bake | Goes on the **finished Studio v2 full-kit room** (Track 2, Studio v2 M6), not today's pilot room. Track 1 gives today's room a lighter, real-time night look |
| Scene transfer cap | Raised from 1,500,000 to **2,500,000** encoded bytes of scene JavaScript and assets (see [Budget amendment](#budget-amendment)) |
| Workers | Claude workers for every lane, engineering included, until Codex usage resets |

This builds on three earlier requests:
- the robot "just stays static in one place";
- chat and responses should be "shown in floating windows next to it, all the retrievals should pop up and float around it in a very futuristic way";
- the studio "feels clunky and unimpressive right now".

## North-star frames

These set the look and layout. They are generated concepts, not production art:
- text on screens and cards is placeholder made by the model;
- frame 08 adds a ceiling truss;
- the robot is drawn larger than it is in the room.

| Frame | What it shows |
|---|---|
| [07, desktop](direction-v01/07-north-star-night-cyan.jpg) | Night studio with cyan holograms. The chat window sits left of the robot, four source cards orbit it, and light threads run from its tray |
| [08, phone](direction-v01/08-north-star-phone-night-cyan.jpg) | Cards fanned around the robot, chat as a bottom glass sheet |
| [03, searching](direction-v01/03-assistant-searching-amber.jpg) | Progress line, input, ring of light above the tray. It is amber in the frame; build it in cyan |
| [02, room](direction-v01/02-room-b-night-studio.jpg) | Room mood only |

## Palette

| Token | Value | Use |
|---|---|---|
| `holo-core` | `#7FF3FF` | Thread cores, card numerals, focus rings, tray projector |
| `holo-edge` | `#36D3E6` | Glass hairline borders, progress |
| `holo-deep` | `#0B5E69` | Glass tint base |
| `holo-glass` | `rgba(10, 34, 42, 0.62)` | Panel fill behind text, with backdrop blur and darkening |
| `holo-glow` | `rgba(64, 226, 255, 0.45)` | Outer glow and bloom-friendly highlights |
| `holo-text` | `#E9FDFF` | Primary text on glass |
| `holo-text-dim` | `#A6E7EE` | Secondary text |
| `warm-led` | `#FFB25E` | LED strips, wall lights |
| `warm-eye` | `#FFC77A` | Robot eyes (hue unchanged) |
| `night-shadow` | `#0B0F16` | Deepest room shadow tone |

Text on glass must keep at least 4.5:1 contrast against the brightest part of the room behind it.

## Architecture

- **Cached room, live robot.** The room renders into a cached HDR target only when the camera, size or room styling changes. Each frame composites that cache (colour and depth), then draws the robot, its contact shadow and any 3D hologram pieces on top, depth-tested. Animation no longer re-renders the room.
- **Optional post-processing.**
  - Effects: bloom (threshold about 1.0 in linear HDR), filmic tone mapping, a vignette and static grain.
  - All tuning lives in one `LOOK` object in `components/studio/scene/render/look.ts`.
  - If the HDR or post chain is unavailable or fails, the scene falls back to direct rendering.
- **Loop policy.** Frames run continuously only while something moves: robot motion, or a camera or dim transition. Otherwise the scene renders on demand. It is suspended when the tab is hidden or the canvas is out of view or zero-sized.
- **Assistant camera.** Asking eases the view, over about 700 ms, to frame the robot: on desktop it leaves room for the chat on the left; on a phone it puts the robot in the upper half. The room dims to about 55 %, and closing eases back. The eye never moves position; framing uses yaw, pitch and field of view only. Reduced motion snaps instead of easing.
- **Robot motion.** Spring-driven, transform-only and allocation-free:
  - idle hover, sway, blinks, ribbon flutter and pointer gaze;
  - beats for summoned, thinking, presenting, no-match and goodbye;
  - a cyan projector on the tray replaces the cream cards.
  
  Reduced motion keeps the robot still.
- **Hologram UI.** HTML glass windows pinned to screen anchors that the scene publishes every frame:
  - a chat window;
  - up to four orbiting source cards, with SVG light threads from the tray;
  - the passage on selection;
  - a bottom sheet on phones;
  - a fixed layout when there are no anchors.
  
  The native `<dialog>` keeps its focus, Escape and inert-background behaviour.
- **Night look on today's room.** A darker light balance, warm emissive LED strips, screen glow and haze planes. All of it is static, so it lives in the cached room.

## Contracts

These are checkpointed before dispatch. Signature changes go through the coordinator.

| Contract | File | Notes |
|---|---|---|
| Anchor channel | `lib/studio-anchors.ts` | `AssistantAnchors { visible, head, tray, pxPerUnit, hostWidth, hostHeight }`, in CSS pixels of the scene host. `createAnchorChannel()` rethrows listener errors asynchronously, so they never break the render loop |
| Scene prop | `lib/studio-contract.ts` | `StudioSceneProps.assistantAnchors?: AnchorChannel`. Stable for the mount: create it once with `useState` |
| Robot API | `components/studio/scene/robot/types.ts` | `setPointer(ndc \| null)`: values may exceed ±1 and the presentation clamps them. `readAnchors(head, tray)`: world space, visor centre and tray centre |
| Publisher | `components/studio/scene/controller.ts` | `publishAnchors()` runs after every rendered frame while the robot exists and publishes `null` on release or disposal. A window `pointermove` listener feeds `setPointer` |

## Lanes

Each lane works in its own Orca child worktree branched from the contract checkpoint. It commits on its own branch and never pushes. The full specs are in [`build-v01/specs/`](build-v01/specs/), and evidence goes to `build-v01/<lane>/`.

| Lane | Owns | Must not edit |
|---|---|---|
| `render` | `scene/controller.ts`; new `scene/render/**`; `scene/view-config.ts`; view types in `scene/types.ts`; renderer, loop, camera and anchor tests in `scene/verify-controller.mjs` | `robot/**`, room builders, app and assistant UI |
| `motion` | `scene/robot/**` except the GLB and `runtime-profile.json`; robot test blocks in `verify-controller.mjs`; new `robot/verify-motion.mjs` | Controller, render, room, app and assistant UI |
| `ui` | `components/studio/assistant/**`; `components/studio/StudioExperience.tsx`; `app/studio/StudioShell.tsx`; `app/studio/studio.module.css`; assistant UI tests and browser scripts | `scene/**`, `lib/assistant/**`, contract files |
| `night` | `scene/build-studio.ts`; `scene/textures.ts`; new `scene/night/**`; lighting and material assertions in `verify-pilot.mjs` | Controller and render (exposure, bloom); GLBs; `load-pilot.ts`; `build-full-studio.ts`; robot; app and assistant UI |

Then the coordinator:
1. merges the lanes;
2. runs every check;
3. tunes `LOOK` against the frames;
4. asks an independent Claude reviewer (not one of the authors) for a visual and code review;
5. reports.

## Budgets and gates

| Gate | Limit |
|---|---|
| Scene transfer: encoded scene JS and assets, cold load, after Ask | 2,500,000 B or less |
| Peak draw calls / triangles | 200 / 200,000 or fewer |
| Shadow-casting lights | Exactly 1 |
| Canvas device pixel ratio | 1.5 or less (unchanged) |
| Desktop scheduling | Request-delay p95 (time between requestAnimationFrame callbacks) of 33 ms or less, at 1440 × 900 with deviceScaleFactor 2 and at 390 × 844 with 1.5. Measure the idle robot loop and Ask with sources, two runs each, and report every run |
| Checks | `npm run typecheck`; the Studio CPU tests plus any new test files; `npm run test:assistant && npm run eval:assistant`; `npm run lint`; `npm run build -- --no-lint` |

## Budget amendment

From 19 November 2026, new measurements use a cap of **2,500,000** encoded bytes for scene JavaScript and assets. Owen: "yes raise the limit".

This replaces the 1.5 MB cap in two places:
- [the test specification](../../.omx/plans/test-spec-immersive-studio-v2.md);
- `wholeSceneHardLimits.compressedAssetsPlusSceneJsBytes` in `design/studio-v2/asset-pipeline/full-kit/full-kit-profile-v1.json`.

The v1 profile file is left byte-for-byte unchanged, because full-kit validation reports and the M4 identity freeze record its SHA-256. The next version of the full-kit profile carries the new value. Historical reports keep their verdicts against 1.5 MB.

The same direction retires the test specification's "no idle loop" rule for the assistant robot. The robot animates only while it is visible and motion is allowed, and post-processing stays optional, with direct rendering as the fallback.

## Track 2 (later)

Track 2 is a Blender lightmap bake in the night-studio mood for the finished Studio v2 full-kit room. It is part of Studio v2 M6 lighting and must fit the 2.5 MB cap.

Studio v2 is held at the M4 export, which needs about 5 GB of free memory. Its engineering worker was Codex, so continuing it this week means using Claude workers there too.
