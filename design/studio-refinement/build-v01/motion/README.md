# Robot motion: build v01 evidence

19 November 2026. Lane: motion (robot motion system), branch `OwenC05/sr-motion`, task `task_371d908ea357`.

This lane makes the robot move continuously whenever it is on screen: it idles, follows the pointer and reacts to the real assistant state. The motion uses springs, changes transforms only and allocates no Three.js objects per frame. Under reduced motion the robot holds still. The cream cards on the tray are replaced by a cyan holographic projector with four source shards.

## What changed

| File | Change |
| --- | --- |
| `components/studio/scene/robot/motion/spring.ts` | New. Closed-form damped `Spring` (exact for any `dt`, no-op on invalid `dt`) and `RotationSpring` (works in the tangent space of its target; unit length; takes the short way round). |
| `components/studio/scene/robot/motion/noise.ts` | New. Seeded mulberry32 clocks for blinks (every 2.5–6 s, 140 ms each) and idle saccades (holds of at least 0.9 s inside a radius, with returns to centre). |
| `components/studio/scene/robot/motion/beats.ts` | New. `readMotionState` maps the assistant input to a motion state; `beatsBetween` detects edges (summoned, thinking, presenting, no-match, goodbye, selection). |
| `components/studio/scene/robot/motion/rig.ts` | New. The rig. Per-binding pose springs; idle life (bob, sway, a trailing tray, drifting mittens, ribbon flutter, blinks, saccades); pointer gaze with the pupils ahead of the head; beat timelines; projector and shard driving; `readAnchors`; `settle`. Per-frame scalars live in one object to avoid number boxing. |
| `components/studio/scene/robot/motion/bench-motion.mjs` | New. Micro-benchmark for timing and allocation (see below). |
| `components/studio/scene/robot/cards.ts` | The cream cards become an additive cyan tray projector `#7FF3FF` (ring, dashes and a light curtain) plus four source shards. The `cards` array semantics and `userData` (identity, runId, key, rank) are kept. Two geometries and five materials, `depthWrite` off, robot materials untouched. |
| `components/studio/scene/robot/presentation.ts` | Drives the rig from `apply` (pose, state, beats, shards, selection). `advance(now)` uses the real `dt`, and the first frame after a settle only syncs the clock. `setPointer` and `readAnchors` are forwarded. Reduced motion settles immediately. The signatures in `types.ts` are unchanged. |
| `components/studio/scene/robot/test-support.mjs` | Loads the motion modules; adds `recordingPresentation()`, which runs the real presentation over a recording rig. |
| `components/studio/scene/robot/verify-motion.mjs` | New. 18 tests covering springs, noise, beats, idle, gaze, reduced motion, settle, every beat, the projector and shards, anchors, the `advance` contract, dispose, constructor-counted allocation and the 0.3 ms budget. |
| `components/studio/scene/robot/verify-robot.mjs`, `verify-cleanup.mjs` | Updated for shards plus projector, spring retargets, live idle after settle, and cleanup of the projector resources. |
| `components/studio/scene/verify-controller.mjs` | Robot blocks only (+11/−5 lines): idle life keeps exactly one frame queued while the robot is visible; it stops under reduced motion and resumes settled after suspension. |

## How the brief is met

1. **Motion core.** `Spring` and `RotationSpring` are exact closed-form integrators. Noise comes from seeded clocks. A constructor-counting test finds no Three.js objects created per frame in seven states.
2. **Idle life**, measured over 14 s with the panel closed:

   | Channel | Measured |
   | --- | --- |
   | Bob | 0.0225–0.03 world units, 3–5 cycles (period 3.5 s) |
   | Sway roll | 2.2–2.5° (period 6.2 s) |
   | Sway yaw | 3.5–4° (period 6.8 s) |
   | Tray | lags the body (sign agreement above 80 %) |
   | Blinks | 2–6, each 138–140 ms |

   Mittens and ribbon move, and saccades run when there is no pointer. Idle also runs with the panel open.
3. **Gaze.** `setPointer(ndc)` reaches ±14° yaw and ±9° pitch, with the pupils leading. The input is clamped (40 behaves like 1), `null` or `NaN` returns to idle, and the pointer is ignored under reduced motion.
4. **Beats** are fired once per edge, with each effect isolated by twin rigs:

   | Beat | Measured |
   | --- | --- |
   | Summoned | hop above 0.01 |
   | Thinking | tilt about 8°, eyes up and to one side, projector pulsing (1.0 ± 0.6) |
   | Presenting | tray tilt above 2.5°, mittens above 5°, projector above 1.9 and steady |
   | No-match | shrug above 12°, at least 3 head-shake reversals |
   | Goodbye | bow above 5°, then neutral below 0.5° |
   | Selection | glance above 10° toward the source, nod above 1° |
5. **Projector.**
   - Linear HDR levels are 0.16 when closed and 0.32–0.4 when open.
   - Thinking pulses at 1.0 ± 0.6; presenting holds steady at 2.0.
   - The four shards rise in a stagger, glow above 1 in flight, then rest exactly.
   - The robot's emissive materials are untouched.
6. **`readAnchors`** returns the face-mesh centre and the tray centre in world space, with no allocation. These are not the head pivot, and they follow the motion.
7. **`advance(now)`** returns true while motion is allowed and data is applied, idle included. It returns false after `dispose`, under reduced motion, or before any data. A non-finite `now` settles and returns false. `settle()` snaps exactly, leaving under 0.05° of residual motion one frame later.
8. **Reduced motion** keeps the robot still with exact settled poses, and live toggling works both ways at the presentation level. One browser caveat sits in the render lane; see the gaps below.
9. **Tests:** `verify-motion.mjs`, plus the robot blocks in `verify-controller.mjs`.
10. **Performance:** see the micro-benchmark below. The mean is about 0.05–0.07 ms per frame against a 0.3 ms budget.

## Checks (final run, after the evidence capture)

| Command | Exit | Result |
| --- | --- | --- |
| `npm run typecheck` | 0 | clean |
| `node --test …/verify-controller.mjs …/verify-pilot.mjs …/verify-full-kit.mjs …/robot/verify-motion.mjs` | 0 | 182 tests, 182 pass, 0 fail (72 + 20 + 72 + 18) |
| `npm run test:assistant` | 0 | 113 pass, 0 fail |
| `npm run eval:assistant` | 0 | report written |
| `npm run lint` | 0 | no ESLint warnings or errors |
| `npx eslint` on the three new `.mjs` scripts | 0 | clean |
| `npm run build -- --no-lint` (dev server stopped first) | 0 | compiled; `/studio` 12.4 kB |
| `node --test …/robot/verify-robot.mjs …/robot/verify-cleanup.mjs` | 0 | 15 + 15 pass |
| `node --test …/robot/verify-envelope.mjs` (not in the required list) | **1** | fails at the per-binding angle cap; see the gaps |

`package-lock.json` is unchanged and no dependencies were added.

## Browser evidence

**How it was captured.**
- `npx next dev -p 4212` served `/studio` in Orca's embedded browser at 1440 × 900, device scale 2.
- `capture-motion.mjs` drove the browser through the `orca` CLI with `goto`, `viewport`, `eval`, `screenshot` and `exec "set media …"`.
- Two evidence-only hooks were installed in the page after load; nothing ships:
  - `requestAnimationFrame` is wrapped, so each frame is read from the WebGL canvas straight after the app renders it;
  - `fetch('/api/assistant')` can be held for 3.2 s, so the thinking state lasts long enough to film. Retrieval itself is untouched, and generation stays disabled.
- Each state is a contact sheet (`<state>.jpg`) with each tile's timestamp, plus the individual crops in `frames/`. Crops are 300 × 300 CSS px around the robot.
- `capture.json` holds the per-frame timing, panel state and card count.

| Sheet | Frames / span | What it shows |
| --- | --- | --- |
| `idle.jpg` | 9 / 2.1 s | Panel closed, no pointer: bob, sway, saccades, blink, ribbon. Faint cyan ring on the tray. |
| `gaze.jpg` | 8 / 1.8 s | Pointer sweeps left to right across the top of the canvas; the pupils lead and the head follows. |
| `summoned.jpg` | 10 / 3.7 s | Panel opens: hop into attention, mittens rise, the projector brightens to the open level. |
| `thinking.jpg` | 10 / 2.0 s | Request held: head tilts, eyes look up and to one side, the projector curtain pulses. |
| `presenting.jpg` | 10 / 1.8 s | Three hits arrive: tray tilts, mittens open, shards launch, steady bright projector. |
| `selection.jpg` | 8 / 1.4 s | Source 3 chosen: a glance toward its shard and a nod. |
| `no-match.jpg` | 10 / 1.7 s | Nonsense query: projector fades, shrug, two head shakes. |
| `goodbye.jpg` | 10 / 2.0 s | Panel closes: bow, hold, back to neutral. |
| `idle-full.jpg`, `presenting-full.jpg`, `no-match-full.jpg` | – | Full-viewport context screenshots. |
| `reduced-motion-still.png` | – | Reduced-motion still (lossless). |

**Reduced motion.**
- Emulated with `prefers-reduced-motion: reduce`; `matchMedia(...).matches` was true.
- The page rendered 0 frames in 2 s.
- Two lossless screenshots taken 1.5 s apart are byte-identical, so not one pixel moved. The shared SHA-256 is `fba7de9f3a61bdbe5cec2ebeb6bf6376f0477b914f724c44864e707381965824`.
- Turning reduced motion off rendered 0 frames in 2 s, which is the controller gap below.
- After one ordinary invalidation (a 1 px viewport nudge), idle resumed at 31 renders in 2 s.

**Frame pacing in this browser.**
- Orca's embedded browser delivered about 15 rAF/s at both device scale 1 and 2, measured at 29–31 renders in 2 s while idle.
- The whole app frame callback costs 2.1 ms of CPU on average (maximum 4 ms while idle), so the cap is the browser's own pacing, not this scene.
- Opening the panel caused one rAF gap of about 1 s. Long tasks over that interval totalled about 205 ms (a 151 ms dialog open in dev mode, then 54 ms), so most of the gap is outside JavaScript.
- Motion integrates the real `dt`, so poses are correct at any frame rate. Tiles therefore aren't evenly spaced; read each tile's timestamp.

To reproduce:
1. `npx next dev -p 4212`
2. `orca tab create --url http://localhost:4212/studio --json`
3. `node design/studio-refinement/build-v01/motion/capture-motion.mjs <browserPageId>`

## Micro-benchmark

`node --expose-gc components/studio/scene/robot/motion/bench-motion.mjs`. It times CPU only, with no WebGL: `presentation.advance()` on the real GLB rig in the worst realistic frame. That frame has the panel open, four sources presenting, a selection beat running, and gaze following a moving pointer through a camera. It runs 3,000 warm-up frames, then 20,000 timed frames at a 60 fps clock.

The host is an Intel i7-11800H with 16 GB of RAM, running Windows 11 and Node 24.21.0. The runs below came after the coordinator's Blender export had finished, with the dev server and browser closed:

| Run | Mean | p50 | p99 | Max |
| --- | --- | --- | --- | --- |
| 1 | 0.066 ms | 0.055 ms | 0.155 ms | 0.78 ms |
| 2 | 0.069 ms | 0.058 ms | 0.166 ms | 1.04 ms |
| 3 | 0.048 ms | 0.045 ms | 0.098 ms | 0.65 ms |

The budget is 0.3 ms per frame, so the mean leaves at least 4× headroom and p99 stays under the budget. A run taken while the browser tab was still rendering beside it reached a p99 of 0.31 ms. That shows host contention, and is why the numbers above were taken on a quiet machine. `verify-motion.mjs` also asserts a mean below 0.3 ms over 6,000 frames.

**Allocation.**
- A constructor-counting test subclasses 12 Three.js math classes (Vector2/3/4, Quaternion, Euler, Matrix3/4, Box3, Sphere, Color, Ray, Plane) and finds 0 objects created per frame across 7 states.
- A GC probe over 300,000 frames recorded 48 young-generation scavenges and about 50 B of heap growth per frame, which is one minor GC roughly every 100 s at 60 fps.
- The residual is most likely number boxing at the boundary between vm contexts: the test harness loads every module into its own vm context, which blocks inlining. It was not measured in a browser bundle, where all modules share one realm.

## Known gaps

1. **`verify-envelope.mjs` fails, and is left unweakened.**
   - Its continuous proof assumes poses move by a non-overshooting smoothstep slerp, with rotation caps taken from the pose endpoints. Springs, idle life, gaze and beats break that on purpose. The shard flight and the projector curtain also fall outside its old card box.
   - `envelope-excess.mjs` runs the test's own scenario driver with the two motion assertions turned into counters, plus 20 s per state at the pointer extremes. Results are in `envelope-excess.json`.
   - Rotation over the proved cap: head 32.7° (cap 13.0°), mittens 45.1° and 61.9° (caps 24° and 32°), root 9.7° (cap 0°), lower lids 17.9° (cap 4.7°; these are blinks), tray 16.2° (cap 14°).
   - The world AABB of the occluders plus visible shards stays inside the old proved box except 0.019 world units (about 1 cm) below `y-min`. 78 of 11,400 samples fall outside, all by that margin.
   - The test's eye-gap invariant (pupil above lid) is broken during blinks by design.
   - The P2 neighbour margins the test reports were already negative for the unchanged proof box: −1.97° TypeForge, −3.42° wall lights, −0.72° speaker. Those hard-coded neighbour angles are stale whatever the motion does.
   - A sound new bound needs either an envelope clamp built into the rig, with the proof re-derived from its caps, or an L1 impulse-response bound per spring channel plus a bound on the tangent-space rotation spring under retargets. This is a design decision about the scene-clearance guarantee and is not done here.
2. **Reduced motion OFF doesn't restart the loop (render lane).**
   - `controller.ts:529` invalidates only for `presentationChanged || reducedMotion`, so switching reduced motion off leaves the robot parked until some other invalidation. `trackPointer` doesn't invalidate either.
   - The presentation side is correct and tested: its next `advance` returns true.
   - Fix: invalidate when `reducedMotion !== previousReduced`.
3. **Continuous rendering while the robot is visible.** Idle life means `advance()` stays true, so the controller re-renders the whole studio every frame while the robot is on screen. CPU cost for the motion is tiny (above), but GPU cost is a render-lane budgeting decision.
4. **Presenting projector clips.** At 2.0 linear it reads as a white curtain in these dev captures; there is no bloom or tone-mapping headroom yet, and the shards are hard to pick out at this size. Bloom from the render lane decides the final look. `MOTION.projector.presenting` and `MOTION.beam.presenting` in `rig.ts` are the knobs.
5. **Intended behaviour changes**, reflected in tests:
   - an open panel with an idle or dismissal pose now maps to attention;
   - `generating` counts as thinking;
   - `advance()` returns true whenever data is applied and motion is allowed.
