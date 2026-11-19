# Lane spec: render (renderer, camera, loop)

## You are

One of four parallel Claude workers on Track 1 of the Studio refinement for Owen's portfolio site. The stack is Next.js 15 App Router, React 19, TypeScript and Three.js 0.187. The other lanes work at the same time on separate branches, and the coordinator merges them.

## Goal

Make the Studio renderer ready for a robot that moves all the time and for the hologram presentation, at higher visual quality, without making performance worse. Add the assistant camera move and the room dim, and keep the anchor contract working.

## Read first

1. `design/studio-refinement/plan-v01.md`. It holds the decisions, palette, architecture, contracts, lane ownership and budgets, and it is authoritative for this work.
2. The north-star frames in `design/studio-refinement/direction-v01/`:

   | Frame | Use |
   |---|---|
   | `07-north-star-night-cyan.jpg` | Desktop |
   | `08-north-star-phone-night-cyan.jpg` | Phone |
   | `03-assistant-searching-amber.jpg` | Searching beat; build it in cyan |
   | `02-room-b-night-studio.jpg` | Room mood |

   The README in that folder lists artefacts that are not targets.
3. `CONTRIBUTING.md`, for checks and evidence norms.

## Workspace and Git rules

- **Your branch.** You are in your own Orca child worktree, on your own branch, created from the coordinator's contract checkpoint on `feature/portfolio-assistant` (`git log -1` shows it).
  - Commit finished work on this branch in focused commits (`feat:`, `fix:`, `test:`, `docs:`).
  - Never push, merge, switch branches or touch other worktrees.
  - `C:\Users\Owenc\orca\Portfolio-assistant` belongs to the coordinator, and `C:\Users\Owenc\orca\Portfolio` to Owen's Studio v2 work.
- **Setup.** Orca runs `npm install` as the worktree's setup step, in parallel with you, so wait for it to finish before running checks.
  - If `package-lock.json` changes, restore it with `git checkout -- package-lock.json`.
  - Add no npm dependencies. `three/addons/*` is available.
- **Your files only.** Edit only the files listed below. If you need a change in another lane's file, don't make it. Describe it in your report, or ask the coordinator with Orca's `ask` command if it blocks you.
- **Contract.** Keep the contract signatures in `lib/studio-anchors.ts`, in `lib/studio-contract.ts` (`assistantAnchors`) and in `components/studio/scene/robot/types.ts` (`setPointer`, `readAnchors`). Ask before changing them.
- **Privacy.** Don't send screenshots or repository content to external services. Keep evidence local.
- **Assistant backend.** Generation stays disabled. Don't change retrieval or backend code (`lib/assistant/**`, `app/api/**`).

## Shared constraints

- Reduced motion (`prefers-reduced-motion`, or the `reducedMotion` prop) means no continuous motion.
- Keep keyboard, focus and screen-reader behaviour.
- Render on demand when nothing moves, and suspend when the tab is hidden or the canvas is out of view.
- A robot or overlay failure must never break the room, and the HTML stays usable without WebGL.
- Budgets:

  | Limit | Value |
  |---|---|
  | Draw calls | 200 or fewer |
  | Triangles | 200,000 or fewer |
  | Shadow-casting lights | Exactly one |
  | Canvas DPR | 1.5 or less |
  | Encoded scene JS and assets | 2,500,000 bytes or less |

## You own

- `components/studio/scene/controller.ts`
- `components/studio/scene/render/**` (new)
- `components/studio/scene/view-config.ts`, and view-related types in `components/studio/scene/types.ts`
- In `components/studio/scene/verify-controller.mjs`: the renderer shim, and the loop, camera and anchor tests. Leave the robot-specific test blocks to the motion lane, apart from mechanical updates that your shim changes force.
- New test files, such as `components/studio/scene/verify-render.mjs`
- `design/studio-refinement/build-v01/render/**`

## Do not edit

- `components/studio/scene/robot/**`
- `build-studio.ts`, `build-full-studio.ts`, `textures.ts`, `load-pilot.ts`, `load-full-kit.ts`
- Anything under `app/`
- `components/studio/assistant/**` and `components/studio/StudioExperience.tsx`
- `lib/**`

## Build

### 1. Cached room and live layer

- Put the robot on its own layer: the `StudioAssistantPlacement` group and its descendants, added in `startRobot()`. Enable both layers on the lights.
- Render the room into a cached HDR target: HalfFloat, MSAA where supported, with a depth texture. Re-render it only when it is invalidated by:
  - a change of camera pose, field of view or size;
  - room styling, i.e. the hover and selection borders in `styleTargets()`;
  - a shadow refresh.

  Dimming can be applied in the composite instead.
- Each frame, composite the cached colour (multiplied by the dim factor) and the cached depth, using a full-screen pass that writes `gl_FragDepth`. Then render the live layer depth-tested against it.
- Occlusion must match today's, for example at the desk edge and where monitors sit in front of or behind the robot. Check the robot's silhouette for halos or stair-stepping where MSAA edges meet the cache.
- The robot no longer takes part in the static shadow map. Instead, add a soft contact shadow on the desk under it, in the live layer, sized and faded by hover height.
  - Find the desk height by raycasting down from the robot once, after it attaches.
  - Keep exactly one shadow-casting light; the controller asserts this.

### 2. Post-processing (three/addons), with a fallback

- **Bloom.** Use a threshold of about 1.0 in linear HDR, so that only emissive and practical highlights glow: LED strips, wall lights, monitor glow, robot eyes and hologram elements.
- **Filmic tone mapping.** Choose ACES or AgX by comparing against frames 02 and 07. Set exposure for the darker night room.
- **Vignette and grain.** A subtle vignette, plus static grain: no shimmer while idle, and none under reduced motion.
- **One place to tune.** Put every value in one exported `LOOK` object in `components/studio/scene/render/look.ts`, so the final tuning pass edits one place: exposure, tone mapping, bloom strength, radius and threshold, vignette, grain, dim factor and transition durations.
- **Output and fallback.** Keep sRGB output correct. If HalfFloat targets, MSAA or a post pass are unavailable or throw, fall back to the direct render path. The room must never go blank because of post-processing.
- **Picking.** Picking keeps using the real camera. Post-processing must not change hit-testing.

### 3. Loop policy

- Render continuously only while something moves:
  - `robot.advance(now)` returns true;
  - a camera transition is running;
  - a dim transition is running.
  
  Otherwise, render on demand as today.
- Keep suspension and resume: document hidden, IntersectionObserver, zero size.
- Measure the main-thread cost of a frame with only idle motion. If it is worthwhile, throttle idle-only frames to 30 fps. Camera and beat transitions stay at full rate.
- On your branch, the robot's `advance()` still returns false once settled, because the motion lane is adding the idle loop in parallel.
  - In the CPU tests, test continuous frames with a test double.
  - For browser measurement, patch `presentation.ts` locally so it keeps returning true. Do not commit that patch.

### 4. Assistant camera and dim

- When `assistant.panelOpen` turns true, ease over about 700 ms from the current yaw, pitch and field of view to an assistant view that frames the robot:

  | Layout | Robot position |
  |---|---|
  | Desktop | Head at about 62 % of the width and 40 % of the height, leaving room on the left for the chat window (frame 07) |
  | Phone (640 px wide or less, or portrait) | Centred horizontally in the upper 45 % (frame 08) |
- The eye never translates (see the comment in `view-config.ts`). Frame the robot with yaw, pitch and field of view.
- Put the presets in `view-config.ts`, as art-owned constants beside `STUDIO_VIEW`.
- Closing eases back to the pose the visitor had before. Reduced motion snaps instead of easing.
- While the assistant is open, dim the cached room to about 55 % brightness, eased together with the camera. The robot and holograms keep full brightness.
- Look-drag and view commands stay disabled while the panel is open; this is existing behaviour.

### 5. Anchors

- The coordinator has already added `publishAnchors()`, `trackPointer()` and `pointerExit()` to `controller.ts`. Keep the contract they implement.
- Anchors must publish on every rendered frame while the robot exists, including during camera transitions and idle motion.
- Publish `null` when the robot is absent, released or disposed, or when the scene is unavailable.
- `pxPerUnit` must be correct for the current field of view.
- Add CPU tests for:
  - the publish and withdraw lifecycle;
  - projection against a known camera;
  - the pointer's NDC mapping;
  - no leaked listeners after dispose.

### 6. Instrumentation

- Keep the canvas `data-*` hooks that scripts use correct: `studioRenderCount`, `studioDrawCalls`, `studioTriangles`, `studioFov`, `studioDpr`, `studioYaw`, `studioPitch`, `studioEye` and the `assistant*` hooks.
- Draw calls and triangles must be per-frame totals, including the composite and post passes.
- Add hooks that show whether the post chain or the fallback is active, and the current loop mode.

### 7. Performance evidence (required)

Measure on a production build in Chromium, in two windows:
- 1440 × 900 at deviceScaleFactor 2 (the canvas DPR stays capped at 1.5);
- 390 × 844 at deviceScaleFactor 1.5.

Record, for each window:
- **Request-delay p95** for requestAnimationFrame, with a target of 33 ms or less, over at least 10 s for each case:
  - **Idle:** the room with the robot visible and idle motion forced on, using the local patch above.
  - **Ask:** the Ask panel open with four sources. Ask "What have you built with retrieval?".
- **Peak draw calls and triangles.**
- **Encoded transfer:** the total of scene JS and GLBs on a cold load, after Ask.

Do two runs per window and case, and report every run. The previous build failed one of two desktop runs at 41.6 ms, so failures stay visible. If time allows, measure the unmodified checkpoint the same way for comparison.

For the previous method, see `design/assistant/robot/integration/final-browser-v01/performance.run.mjs` and `design/assistant/robot/review/g4-v04-performance/review.md`.

## Checks

All of these must pass in your worktree before you report done. A non-zero exit is a failure: fix it, or report it as a blocker with the output.

```sh
npm run typecheck
node --test components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs
npm run test:assistant && npm run eval:assistant
npm run lint
npm run build -- --no-lint
```

- Add any test file you create to the `node --test` command, and name it in your report.
- Stop your dev server before building; only one process may write `.next`.
- Update the tests for behaviour you change on purpose. Never delete or weaken a test just to get a green result. If a test's premise is obsolete, explain why in your report.

## Browser verification

- Run the app on **port 4211**: `npx next dev -p 4211`, or for performance, `npm run build` then `npx next start -p 4211`. The Studio is at `/studio`.
- Capture screenshots at 1440 × 900 and 390 × 844, using Orca's browser or the chrome-devtools MCP. See the `orca-cli` skill; `scripts/verify-studio-assistant-browser.mjs` shows the `orca eval` / `orca snapshot --page` pattern.
- Save evidence under `design/studio-refinement/build-v01/render/`, with a `README.md` that says what you checked, how, and the results, failures included.
- Describe honestly what does not yet match the frames.

## Done when

- All checks pass.
- A moving robot costs much less per frame than re-rendering the whole room.
- The evidence folder holds a README; captures at both sizes of the idle room and of Ask open, with the dim and framing; and the measurements, with their method.
- The `LOOK` values are documented in the README.

## Report

Finish with Orca's `worker_done`, including:
- what changed, by file;
- how it meets the goals;
- every check, with its exit code and pass counts;
- evidence paths;
- known gaps;
- requests for other lanes;
- your final commit SHA(s).
