# Track 1 integration review

20 November 2026. Code review of `feature/portfolio-assistant` at `b86071f`, for run `run_7418c9031680` (task `task_838fc116b0a0`). The brief is in `specs/integration-review.md`.

**Reviewer.** Claude Opus 5.5, high effort, in a fresh session with no lane context. The lanes were also written by Claude sessions, so this review is independent of their context, but not of the model.

**Scope.** `git diff 9f0d725..HEAD`, limited to `app/`, `components/`, `lib/` and `.github/`. The look is out of scope; root checks it with captures.

**Method.**
- I read the diff against the plan, the four lane specs and the four lane READMEs.
- I reproduced findings on the CPU using scratch copies of `verify-controller.mjs` and the robot test support. The copies change only `import.meta.url`, so packages resolve from the scratch folder. They run the real controller, pipeline, robot GLB, presentation and `holo/layout.ts`, with scratch tests appended (SCRATCH-1 to SCRATCH-5).
- I also ran two node scripts, one against `holo/layout.ts` and one against the bloom prefilter formula.
- I started no dev server or browser. Nothing is committed apart from this file.

## Summary

| Severity | Count |
| --- | --- |
| Blocker | 0 |
| Important | 3 |
| Minor | 10 |

The lanes fit together well. At the seams, layer membership, light layers, the anchor contract, disposal and the reduced-motion paths all hold. There are two real seam bugs:
- the robot's idle loop ignores whether the robot is on screen;
- the scene and the UI use different definitions of "phone".

The imperative hologram stage, where those seams meet the DOM, has no tests.

## Findings

### 1. Important: the loop runs continuously while the robot is off-screen

- **Where:** `components/studio/scene/robot/presentation.ts:118`, `components/studio/scene/controller.ts:478`.
- **Failure:**
  - `advance()` returns true whenever data is applied and motion is allowed. It doesn't test visibility, so `animating = robotMoving || viewMoving` keeps the loop continuous.
  - **Phone, default view:** the robot is out of shot at yaw −13; its head is at x 687 on a 390 px host. The scene still draws every frame: the composite, 9 bloom passes and a full-resolution grade, 11 passes in all.
  - **Desktop:** the same happens whenever the visitor looks left (yaw −38).
  - On the phone's landing view this drains battery and adds heat while nothing on screen moves.
  - The plan says the robot "animates only while it is visible and motion is allowed".
- **Verified:**
  - SCRATCH-5, phone at 390 × 844, home view: `visible: false`, `loop: continuous`, 30 renders in 30 frames, 11 passes per frame.
  - SCRATCH-1, desktop at yaw −38: `visible: false`, 60 renders in 60 frames.
- **Fix:** gate `robotMoving` on the robot being in view, for example on the `visible` flag `publishAnchors` computes, or on a non-empty live box from the pipeline. Settle the robot while it's out of view. Camera changes already invalidate, so the loop resumes when the robot comes back.

### 2. Important: the scene and the UI disagree on what a phone is

- **Where:**
  - `components/studio/scene/controller.ts:392` uses `innerWidth <= 640 || aspect < 0.9`;
  - `components/studio/assistant/holo/layout.ts:47` uses `(max-width: 640px), (pointer: coarse)`, as does the CSS at `assistant.module.css:826`;
  - the specs disagree too: `specs/render.md:120` says "or portrait" and `specs/ui.md:135` says "or with a coarse pointer".
- **Failure:** in two common windows the camera framing and the overlay layout come from different presets, and the chat lands on the robot.

  | Window | Camera | UI | Result (SCRATCH-2) |
  | --- | --- | --- | --- |
  | 720 × 900 with a mouse (half-screen laptop) | Phone framing: head (368, 189), tray (360, 341) | Desktop window | Can't orbit, because the robot is left of the chat column. The fallback chat (x 342–662, y 240–660) covers the robot box (x 288–440, y 120–359) |
  | 1180 × 820 touch (landscape tablet) | Desktop framing: head (740, 318), tray (731, 484) | Bottom sheet | Can't orbit, so it falls back. Once the sheet reaches its 55 % cap (top at y 359), it covers the tray and lower body |
  | 390 × 844 and 1440 × 900 | Consistent | Consistent | Orbit, with no overlap |

- **Verified:** SCRATCH-2 runs the real framing and published anchors through `canOrbit`, `chatPlacement` and `robotBox` from `layout.ts`.
- **Fix:** use one predicate on both sides. Either the controller publishes its layout (`compact`) in the anchors or takes it as a prop, or both import one shared query. Choose with the coordinator, since `lib/studio-anchors.ts` is a contract file.

### 3. Important (tests): the hologram stage, the main seam, has no tests

- **Where:** `components/studio/assistant/holo/stage.ts` (530 lines) and `components/studio/assistant/StudioAssistantPanel.tsx:159–191`.
- **Failure:**
  - **What's tested:** `holo/layout.ts`, which is pure and well covered.
  - **What isn't:** nothing calls `createHoloStage`. The panel tests render without layout effects, so the stage never runs. That leaves these untested:
    - subscribing to anchors and scaling them to the host;
    - the orbit and fallback switch, with its delays;
    - the first-mount decision (finding 4);
    - reduced motion and the failure path;
    - disposal of the rAF, the `ResizeObserver`, the visualViewport and media-query listeners, and the channel subscription.
  - **Browser scripts:** the UI lane's scripts ran before the render framing existed. Its README says the phone captures used the fixed layout because the robot was out of shot. So phone orbit has never run against the real framing.
  - **Phone orbit layout:** at 390 × 844 the layout puts the two lower cards over the robot's sides. They sit at (10, 238) and (226, 238), 152 × 110 each, against a robot box of x 127–270, y 113–338. That's for root's look pass, but no test pins it.
  - Findings 2, 4 and 7 all sit in this gap.
- **Verified:** I searched `tests/`, `scripts/`, `components/`, `lib/` and `app/`. Outside the module, the only reference to `holo/stage` is the panel's import.
- **Fix:** add a node test for `createHoloStage` with a fake window, `ResizeObserver`, rAF and anchor channel. Cover the mode transitions, scaling, reduced motion, failure, and disposal (no listeners left, no frame queued).

### 4. Minor: the first stage decision uses the visitor-pose anchors, so the chat slides across the robot on opening

- **Where:** `components/studio/assistant/holo/stage.ts:279` (the first call decides at once), `:307`, `:514`; `assistant.module.css:305` (a 0.45 s `left`/`top` transition).
- **Failure:**
  - The panel's layout effect runs the stage synchronously on mount. At that point the channel still holds the last frame, drawn at the visitor's pose; the scene renders the open state on the next rAF.
  - If the visitor had turned away (yaw −38), the first decision is `fallback`, so the chat sits right-centre.
  - The robot becomes orbitable about 560 ms into the 700 ms ease. After `ENTER_ORBIT_MS` (120 ms), the chat then slides left for 0.45 s, across the robot. Under reduced motion it jumps instead.
  - The default desktop view can orbit from the start, so this only happens from a turned view. On phones the chat is a sheet in both modes, so it doesn't show.
- **Verified:** SCRATCH-4 at 1440 × 900. `canOrbit` is false when Ask opens and at +140, +280 and +420 ms. It turns true at +560 ms (yaw −3.9); the framing finishes at 700 ms.
- **Fix:** don't lock the first decision while the scene is mid-transition. Either the scene publishes its view mix or a "settling" flag, or the stage waits for the first anchors published with the panel open.

### 5. Minor: the room dim comes before the bloom threshold, so practicals stop blooming when Ask opens

- **Where:** `components/studio/scene/render/pipeline.ts:95` (`room.rgb * dim` in the composite), then the prefilter at `:107–125`.
- **Failure:**
  - The cached room is dimmed to 0.55 before the prefilter, so halo energy falls much further than to 55 %. Measured with the prefilter's own formula (threshold 1.0, knee 0.35):

    | Emitter | Linear | Bloom energy, closed → open | Ratio |
    | --- | --- | --- | --- |
    | LED strip | 1.73 | 0.730 → 0.065 | ×0.09 |
    | Ceiling bar | 2.68 | 1.680 → 0.474 | ×0.28 |
    | Wall triangles | 1.29 | 0.293 → 0.003 | ×0.01 |
    | Projector, presenting (live layer) | 2.0 | 1.000 → 1.000 | ×1 |

  - This may be the intended look, but it's a cross-lane interaction nobody tuned: the night lane picked its emitter levels for an undimmed threshold.
- **Verified:** computed from the shader formula, not captured.
- **Fix:** if halos should dim in proportion, scale the prefilter threshold by the dim while it's active. That also strengthens the live layer's bloom, so judge it in the look pass. Otherwise, document the behaviour in `LOOK`.

### 6. Minor: under reduced motion every pointer move renders a full frame

- **Where:** `components/studio/scene/controller.ts:212–213`.
- **Failure:**
  - `trackPointer` invalidates on every window `pointermove` whenever the loop isn't animating, including under reduced motion. There the presentation ignores the pointer, so each frame is identical to the last.
  - A moving mouse therefore drives, at the event rate: the composite, bloom and grade passes; an anchor publish; and, with Ask open, a stage step.
  - The R6 test accepts this ("a gaze change under reduced motion is one frame").
- **Verified:** from the code and the existing R6 assertion (`verify-controller.mjs:2172–2175`).
- **Fix:** skip the invalidate when `reducedMotion` is on, or when the robot isn't in view (finding 1).

### 7. Minor: the hologram layout re-solves on about half the frames while the robot bobs

- **Where:** `components/studio/assistant/holo/stage.ts:342–347`.
- **Failure:**
  - The layout cache key includes the robot's head and tray, rounded to 0.5 px. The idle bob (±0.03 world units, about ±9 px) changes the key on 272 of 600 frames.
  - Each change reruns `computeLayout`, including the `repairOverlaps` grid search, and re-targets the card springs every few frames.
- **Verified:** `layout-bench2.mjs`, phone orbit, same-realm JIT, i7-11800H: p50 0.17 ms, p95 0.45 ms, max 10.1 ms per recompute. A phone CPU is several times slower.
- **Fix:** lay out against a quantised or resting robot position and translate the boxes by the robot's live offset, or key only on card, chat and viewport changes.

### 8. Minor: per-frame allocations and DOM writes in both loops

- **Where:**
  - `controller.ts:447–471`, `:535–538`, `:187–201` (`publishAnchors`), `:428` (a whole robot traverse each frame);
  - `pipeline.ts:366` (closure), `:409–421` (arrays), `:505` (template string), `:617` (destructuring);
  - `stage.ts:328–343` (`Array.from`, `sort`, `map`, `JSON.stringify`) and the template-string transforms.
- **Failure:**
  - On every continuous frame the controller:
    - writes 17 `data-*` attributes, changed or not;
    - allocates strings, `cards.filter(...)` and `position.toArray().join(',')`;
    - publishes 5 small objects and a closure.
  - `trackPointer` also calls `getBoundingClientRect()` on every pointer move, after the stage's style writes, which can force a style recalculation.
  - None of this is large, but it runs 60 times a second indefinitely (finding 1).
- **Verified:** reasoned from the code. The render lane measured a callback p95 of 1–3 ms, so it fits today.
- **Fix:** write `data-*` hooks only when they change, as the stage's `setData` already does. Reuse the anchor objects, and cache the canvas rect on resize.

### 9. Minor: post targets are validated once, so a failed reallocation after a resize gives a black frame instead of the fallback

- **Where:** `components/studio/scene/render/pipeline.ts:466–476` (`sizeTargets` doesn't reset `validated`), `:478–479`, `:676` (GL errors are checked on the first frame only).
- **Failure:**
  - After a resize three reallocates every target. If one comes back incomplete, neither `validate()` nor the GL-error check runs again, so the room renders black instead of falling back to the direct path.
  - Possible causes: a size above `MAX_RENDERBUFFER_SIZE` or `MAX_SAMPLES` on a very large window, or running out of memory on a phone.
- **Verified:** reasoned from the code path, not reproduced.
- **Fix:** reset `validated` in `sizeTargets()`, so completeness and `getError()` are checked again on the first frame after each reallocation.

### 10. Minor: any shader link failure drops the post chain for the session

- **Where:** `components/studio/scene/render/pipeline.ts:455–459` and `:675`.
- **Failure:** the `onShaderError` hook sets `shaderFailed` for any program, including room and robot materials. The next frame throws `PostFailure('shader')`, which permanently turns off bloom and grade over a failure the direct path has too.
- **Verified:** reasoned from the code.
- **Fix:** count only the pipeline's own materials as post failures, for example by recording the programs of the post materials.

### 11. Minor (pre-existing): a device-pixel-ratio change without a resize is ignored

- **Where:** `components/studio/scene/controller.ts:394`. The base controller has the same line.
- **Failure:** when a window moves between monitors with different scaling and its CSS size stays the same, the canvas keeps its old density until the next resize.
- **Verified:** SCRATCH-3. I changed `devicePixelRatio` from 3 to 1 and rendered; the renderer stayed at 1.5.
- **Fix:** listen on `matchMedia('(resolution: <dpr>dppx)')` and call `invalidate(true)` when it changes.

### 12. Minor (tests): R1 and R6 say "while visible" but never test an off-screen robot

- **Where:** `components/studio/scene/verify-controller.mjs:1883` and `:2128`, and the `movingRobot` comment at `:1849–1853`.
- **Failure:** the test names and comments say the loop runs "while the living robot is visible". No case moves the robot out of view, and the code under test has no visibility input. The names describe a property the code doesn't have (finding 1).
- **Verified:** read in the tests, and shown by SCRATCH-1 and SCRATCH-5.
- **Fix:** add an off-screen case alongside the fix for finding 1, or rename the tests.

### 13. Minor (tests): the local `advance()` timing budget sits inside run-to-run noise

- **Where:** `components/studio/scene/robot/verify-motion.mjs:688–694`; `.github/workflows/ci.yml:32`.
- **Failure:**
  - **Local:** the budget is a 0.3 ms mean. Commit `59b0f9c` itself reports local means of 0.25 to 0.35 ms under load, so the plan's local check will flake on a busy machine.
  - **CI:** `node --test` runs all nine files in parallel processes, so the timing test competes with the envelope proof and the full-kit suite. The 1 ms allowance leaves about 6× headroom.
- **Verified:** five isolated local runs passed, with means of 0.067, 0.081, 0.143, 0.149 and 0.166 ms. The 0.25 to 0.35 ms figures come from that commit's message.
- **Fix:** put the hard local budget behind an env flag, or compare against a calibration loop measured in the same process. In CI, run `verify-motion.mjs` with `--test-concurrency=1` or as its own step.

## Checked and sound

- **Layer 1 membership.**
  - The robot root is moved to the live layer on attach (`controller.ts:267`) and again before every frame (`:428`).
  - The projector and shards are children of the tray binding (`cards.ts:198`, `:211`), so they're on layer 1 before they first draw.
  - Picking raycasts with the camera's two-layer mask (`picking.ts:119`, `:194`). The contact raycast is limited to the room layer.
- **Lights and shadows.**
  - Every light is enabled on both layers (`controller.ts:839–845`), and exactly one shadow caster is asserted: the night lane's SpotLight.
  - On the post path the shadow map is drawn with the room-only camera mask, so the robot never enters it.
- **`advance()` and the loop.**
  - Turning reduced motion off restarts the idle loop (`controller.ts:740–746`). That fixes the motion lane's known gap 4.
  - Suspension (hidden, offscreen or zero-sized) settles the robot and the view, then resumes. Settling resyncs the robot's clock, so the first frame after resuming is exact.
- **Panel, framing and dim.**
  - Opening and closing ease yaw, pitch, FOV and dim together. A reversal takes only the remaining share of the duration.
  - The view snaps under reduced motion, before the first frame, and while suspended. The eye never moves.
  - On the post path the dim lives in the composite, so the robot and holograms keep full brightness. The direct path's limits are listed in the render README.
- **Anchors.**
  - Anchors are published after every rendered frame with that frame's camera. They're `null` on release, on dispose and at zero size.
  - The stage scales host-space anchors to the current host.
  - The HTML trails the scene by one frame, because the stage schedules its own rAF from the publish. At idle speeds that's under 0.2 px.
- **Night lane and post.**
  - Emitters stay HDR in the half-float cache.
  - Opaque `toneMapped: false` screens and the night window keep their display colour through the alpha-0 proxies.
  - The projector and shards are tone-mapped (`cards.ts:176`), as the render lane asked.
  - The night lane's additive cards are baked into the cache, under the live layer. From the fixed eye that's safe:
    - the haze curtain ends at x −0.35, while the sight line to the robot crosses its plane at x ≈ 0.59;
    - the wall-light cards sit behind the robot.

    It would only become a problem if cards moved in front of the robot.
- **Partial updates.**
  - three r187 resolves multisampled targets with a full-size `blitFramebuffer`, then invalidates the multisampled colour (`WebGLTextures.js:2403–2416`).
  - The composite restores the whole scissored region every frame.
  - So the scheme follows the GL spec. It has only been confirmed in a browser on ANGLE/D3D11.
- **Shader programs.** I found no per-frame recompiles: the display masks are cached per side, and the per-frame values, exposure included, are uniforms. The warm-up runs once per attachment.
- **Lifecycle.**
  - The controller disposes in order: robot, rAF, listeners and observers, shadows, ledger, pilot, pipeline, renderer.
  - The pipeline releases every target, depth texture, material, geometry and quad, and restores the shader hook.
  - The probe context is lost straight away.
  - The stage removes its rAF, `ResizeObserver`, window, visualViewport and media-query listeners, and its channel subscription.
  - The channel is created once per mount.
  - Context loss still means "unavailable" until a remount. That's pre-existing and by design.
- **Accessibility.**
  - The native modal dialog still contains focus, makes the background inert and handles Escape.
  - Focus goes to the question field on open, as the UI spec asks.
  - Escape collapses an open passage first (`preventDefault` and `stopPropagation`); the next Escape closes Ask.
  - Cards are buttons in a labelled list, named "Source n of N: title", with `aria-expanded` and a labelled passage region.
  - There's one polite status region. The decorative SVG and numerals are hidden.
  - Reduced motion holds in the CSS (shimmer, beam, flow, chat transition) and in the JS (springs, bob, spark, camera snap, a still robot).
  - The contrast tests model the `brightness(0.55)` backdrop over white and amber, the input row, the error panel, and the fallback without `backdrop-filter`.
- **Tests and CI.** Commit `31843a2` replaces the old `advance()` double with a settling stub and adds assertions against the real robot; nothing was weakened. CI now runs all nine scene and robot suites.

## Checks run

- I ran each suite on its own from my scratch copies:

  | Suite | Passed |
  | --- | --- |
  | `verify-controller.mjs` | 83 / 84 |
  | `verify-render.mjs` | 11 / 11 |
  | `verify-pilot.mjs` | 21 / 21 |
  | `robot/verify-robot.mjs` | 15 / 15 |
  | `robot/verify-cleanup.mjs` | 15 / 15 |
  | `robot/verify-motion.mjs` | 21 / 21 |

  The one controller failure is S-T2, which reads its own source file and re-runs it in memory. It fails only because the file is a copy, so it isn't a finding.
- I didn't run `verify-full-kit.mjs`, `verify-types.mjs`, `verify-envelope.mjs`, the assistant tests, the typecheck, lint or the build.
- The reproductions stay in my session scratch folder and aren't committed: `scratch-tests*.mjs`, `layout-bench*.mjs`, and the porting scripts `make-harness.mjs` and `port-*.mjs`.
