# Robot motion: build v01 evidence

19 November 2026. Lane: motion (robot motion system), branch `OwenC05/sr-motion`, task `task_371d908ea357`; motion envelope follow-up, task `task_870437007a97`.

This lane makes the robot move continuously whenever it is on screen: it idles, follows the pointer and reacts to the real assistant state. The motion uses springs, changes transforms only and allocates no Three.js objects per frame. Under reduced motion the robot holds still. The cream cards on the tray are replaced by a cyan holographic projector with four source shards.

The follow-up builds a motion envelope into the rig: every transform is eased into explicit limits just before it is written, so `verify-envelope.mjs` proves its enclosure from the rig's own caps again. See [Motion envelope](#motion-envelope).

## What changed

| File | Change |
| --- | --- |
| `components/studio/scene/robot/motion/spring.ts` | New. Closed-form damped `Spring` (exact for any `dt`, no-op on invalid `dt`) and `RotationSpring` (works in the tangent space of its target; unit length; takes the short way round). |
| `components/studio/scene/robot/motion/noise.ts` | New. Seeded mulberry32 clocks for blinks (every 2.5–6 s, 140 ms each) and idle saccades (holds of at least 0.9 s inside a radius, with returns to centre). |
| `components/studio/scene/robot/motion/beats.ts` | New. `readMotionState` maps the assistant input to a motion state; `beatsBetween` detects edges (summoned, thinking, presenting, no-match, goodbye, selection). |
| `components/studio/scene/robot/motion/rig.ts` | New. The rig. Per-binding pose springs; idle life (bob, sway, a trailing tray, drifting mittens, ribbon flutter, blinks, saccades); pointer gaze with the pupils ahead of the head; beat timelines; projector and shard driving; `readAnchors`; `settle`. Per-frame scalars live in one object to avoid number boxing. Follow-up: `ENVELOPE`, `envelopeLimits()` and the envelope pass at the end of every write; the lifted bob; `createRig` now takes the authored pose set. |
| `components/studio/scene/robot/motion/limit.ts` | New (follow-up). `softCap` and `softRange`: identity below a knee at 80 % of the room, then `tanh` toward the limit, never past it. |
| `components/studio/scene/robot/motion/bench-motion.mjs` | New. Micro-benchmark for timing and allocation (see below). |
| `components/studio/scene/robot/cards.ts` | The cream cards become an additive cyan tray projector `#7FF3FF` (ring, dashes and a light curtain) plus four source shards. The `cards` array semantics and `userData` (identity, runId, key, rank) are kept. Two geometries and five materials, `depthWrite` off, robot materials untouched. Follow-up: `SHARD_BOUNDS` and `PROJECTOR.minBeam`/`maxBeam`. |
| `components/studio/scene/robot/presentation.ts` | Drives the rig from `apply` (pose, state, beats, shards, selection). `advance(now)` uses the real `dt`, and the first frame after a settle only syncs the clock. `setPointer` and `readAnchors` are forwarded. Reduced motion settles immediately. The signatures in `types.ts` are unchanged. |
| `components/studio/scene/robot/test-support.mjs` | Loads the motion modules; adds `recordingPresentation()`, which runs the real presentation over a recording rig. Follow-up: `limitModule` and `poseSet`. |
| `components/studio/scene/robot/verify-motion.mjs` | New. 21 tests covering springs, noise, beats, idle, gaze, reduced motion, settle, every beat, the projector and shards, anchors, the `advance` contract, dispose, constructor-counted allocation and the 0.3 ms budget. The follow-up adds the soft limits, the rig under wild targets with the blink rule, and the curtain and shard bounds. |
| `components/studio/scene/robot/verify-envelope.mjs` | Follow-up. Re-derived from the rig's caps with the same method; see [Motion envelope](#motion-envelope). Now one of the required checks. |
| `components/studio/scene/robot/verify-robot.mjs`, `verify-cleanup.mjs` | Updated for shards plus projector, spring retargets, live idle after settle, and cleanup of the projector resources. |
| `components/studio/scene/verify-controller.mjs` | Robot blocks only (+11/−5 lines): idle life keeps exactly one frame queued while the robot is visible; it stops under reduced motion and resumes settled after suspension. |

## How the brief is met

1. **Motion core.** `Spring` and `RotationSpring` are exact closed-form integrators. Noise comes from seeded clocks. A constructor-counting test finds no Three.js objects created per frame in seven states.
2. **Idle life**, measured over 14 s with the panel closed:

   | Channel | Measured |
   | --- | --- |
   | Bob | 0.0225–0.03 world units, 3–5 cycles (period 3.5 s); since the follow-up it swings about a lifted centre, so its trough is the authored height |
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
9. **Tests:** `verify-motion.mjs` and `verify-envelope.mjs`, plus the robot blocks in `verify-controller.mjs`.
10. **Performance:** see the micro-benchmark below. The mean is about 0.05–0.09 ms per frame against a 0.3 ms budget.

## Motion envelope

**How it works.** At the end of every write, after springs, gaze, beats and idle life are summed, the rig eases each moving binding into its limits (`enforce()` in `rig.ts`):
- **Rotation:** the angle from identity is passed through `softCap`, keeping the axis. `envelopeLimits()` refuses any authored pose past the knee, so settled poses stay exact.
- **Translation:** each axis goes through `softRange`. The range is the authored pose interval, plus room from `ENVELOPE.translation`, plus 6 % of the interval's span for spring overshoot.
- **Ribbon:** it is capped before its pivot offset is derived.

`softCap` and `softRange` are the identity up to a knee at 80 % of the room, then follow `tanh`. Value, slope and curvature match at the knee, and the output never passes the limit. The guarantee holds by construction; no impulse-response bound is involved.

**Caps.** These are the maxima measured before the clamp (`envelope-excess.json`, all scenarios plus 20 s per state at the pointer extremes), rounded up a little:

| Binding | Measured | Cap | Knee |
| --- | --- | --- | --- |
| `APA_root` | 9.66° | 10.5° | 8.4° |
| `APA_head` | 32.71° | 34° | 27.2° |
| `APA_tray` | 16.17° | 18° | 14.4° |
| `APA_lid_lower_L`/`_R` | 17.93° in a blink, 12.73° outside one | 19° in a blink, 8.5° outside one (`lidOpen`) | 15.2°, 6.8° |
| `APA_mitten_L` / `_R` | 45.08° / 61.92° | 47° / 64° | 37.6° / 51.2° |
| `APA_bookmark_ribbon` | 18.71° | 20° | 16° |
| `APA_body`, pupils | 0 | 0 (exact) | – |

Translation room beyond the authored poses, in robot-local units:

| Binding | Room |
| --- | --- |
| Root y | 0.007 below, 0.05 above |
| Pupil x | ±0.0095 |
| Pupil y | 0.0065 below, 0.0095 above |
| Mitten y | ±0.003 |
| Tray y | 0.0045 below, 0.0125 above |
| Every other axis | none, so it stays exact |

**Saturation in practice.** Normal sequences only brush the knees. An open, 2 s, close sequence changes as follows:
- the bow goes from 9.79° to 9.61°;
- the lid from 8.15° to 7.92°;
- the shrug's right mitten from 56.48° to 56.20°.

Only adversarial input reaches deep into a limit. For example, closing the panel straight after opening it stacks the hop's landing on the bow, and the root then rests on its floor.

**The 1 cm dip** was in the dismissal bow.
- **Fixes:** the bob is lifted, so it swings ±0.03 world units about a centre 0.03 higher and its trough is the authored height. The bow dip is halved to 0.004. The tray may lag at most 0.004 below its pose (0.012 above). The root has a soft floor 0.007 below its lowest pose. The placement is unchanged.
- **Result:** the lowest sampled point is now 2.3230, against the old proved 2.3198; before the fix it was 2.3008.
- **Smile:** the goodbye smile drops from −0.14 to −0.06 rad, because on top of the dismissal pose's −4.67° lid it would have run deep into the open-lid cap.

**Shards and projector.**
- `SHARD_BOUNDS` holds each shard's radius (0.088–0.116), height (0.025–0.175) and scale range, and `shardFrame` stays inside them.
- The curtain's height scale eases into 0.02–1.3; the rig asks for at most 1.25.
- The rise (0.9 s), stagger (70 ms), fade-in (0.12) and colour `#7FF3FF` are unchanged, and a test pins them for the UI lane's 180 ms hand-off.

**The eye rule** replaces the old pupil-above-lid invariant, which blinks broke by design.
- **Rule:** outside a blink, each lower lid stays within `lidOpen` (8.5°), so at least half of each pupil stays visible (`pupilVisible`). A blink widens the lid cap toward 19° in proportion to the blink, so the lids cross the pupil only while a blink is active.
- **Why not the literal "never cross":** the downward gaze (pupils 0.006 lower) together with the authored dismissal lid already overlaps the lid edge, so that rule would remove downward gaze and smiles.
- **Continuous proof:** over the decoupled extremes (lowest pupil, any lid rotation up to 8.5°), 51.2 % of each pupil shows. At the full 19° cap it is −21.7 %, meaning fully covered, which is allowed only in a blink.
- **Observed:** across 11,400 samples, the least pupil showing with eyes open is 86.2 % and the largest open-eye lid angle is 8.45°. 56 of the 746 blink samples go past `lidOpen`.

**Proof results** (`verify-envelope.mjs`; full report in `envelope.json`).

The method is unchanged: a recursive conservative enclosure, with rotation balls about identity padded by `2·sin(θ/2)·|v|`, plus trajectory observations. Its caps now come from the rig. Two other things are new:
- It also proves an exact-per-level enclosure: the extreme of `e·Rv` over a rotation ball is `|v|·cos(max(0, ∠(v, e) − θ))` at the box corners.
- Every sample must lie inside both enclosures and inside the old proved box.

| World box (world units) | min | max |
| --- | --- | --- |
| Old proved (8a8b7d1) | 0.3757, 2.3198, −0.6184 | 1.2184, 3.4706, 0.2195 |
| New proved, same padding | −0.1890, 2.0191, −1.1692 | 1.7800, 4.0200, 0.8081 |
| New proved, exact per level | 0.0801, 2.1860, −0.9205 | 1.5222, 3.6702, 0.5135 |
| Sampled, before the clamp | 0.4604, 2.3008, −0.5462 | 1.1376, 3.4205, 0.1558 |
| Sampled, now (11,400 samples) | 0.4610, 2.3230, −0.5462 | 1.1369, 3.4505, 0.1550 |

The sampled box is inside the old proved box.

| P2 margin | TypeForge | Wall lights | Speaker |
| --- | --- | --- | --- |
| Old proved | −1.97° | −3.42° | −0.72° |
| New proved, same padding | −10.58° | −16.91° | −9.05° |
| New proved, exact per level | −6.73° | −8.35° | −4.18° |
| Sampled, before the clamp | −0.57° | −2.33° | −0.82° |
| Sampled, now | −0.57° | −2.81° | −0.46° |

**Why the proved box grows.**
- **How much:** with the same padding it grows by 0.55–0.59 world units on every side except the bottom (0.30). The exact-per-level box grows by 0.13–0.30.
- **Why:** the old proof modelled a spring-free slerp between poses, so its caps were the pose angles (root 0°, head 13°). The new caps cover the real motion:
  - the root rotates up to 10.5° (bow and sway);
  - the head turns up to 34° (pose 13°, gaze 14°, plus shake, glance and think);
  - the root may rise 0.05 above its highest pose (lifted bob plus hop);
  - the curtain and flying shards now count.
- **Breakdown (same padding):** with the old caps alone, the translation room and the tray lights move the top up by 0.081. The root cap on its own then adds about 0.19 per side horizontally, and the head cap about the same. They compound through the recursion.
- **Sampled box:** it stays inside the old one. Against the old sampled box, wall lights lose 0.48° (the lifted bob) and the speaker gains 0.36°.
- **Neighbour angles:** the hard-coded P2 neighbour angles predate this lane and are left as they are, for the browser review to settle.

## Checks (final run of the envelope follow-up)

| Command | Exit | Result |
| --- | --- | --- |
| `npm run typecheck` | 0 | clean |
| `node --test …/verify-controller.mjs …/verify-pilot.mjs …/verify-full-kit.mjs …/robot/verify-motion.mjs` | 0 | 185 tests, 185 pass, 0 fail (72 + 20 + 72 + 21) |
| `node --test …/robot/verify-robot.mjs …/robot/verify-cleanup.mjs …/robot/verify-envelope.mjs` | 0 | 31 pass (15 + 15 + 1) |
| `node components/studio/scene/robot/verify-envelope.mjs` (now required) | 0 | 11,400 samples inside both enclosures and the old proved box; report saved as `envelope.json` |
| `npm run test:assistant` | 0 | 113 pass, 0 fail |
| `npm run eval:assistant` | 0 | report written |
| `npm run lint` | 0 | no ESLint warnings or errors |
| `npx eslint` on the changed robot files | 0 | clean |
| `npm run build -- --no-lint` (no dev server running) | 0 | compiled; `/studio` 12.4 kB |

`package-lock.json` is unchanged and no dependencies were added.

## Browser evidence

These sheets were captured before the motion envelope and were not recaptured. The visible differences since are small:
- the robot idles a little higher, because the bob's trough is now the authored height (on average 0.03 world units higher);
- the bow dips 0.004 less;
- the goodbye smile is gentler;
- extremes ease slightly near their caps.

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

The budget is 0.3 ms per frame, so the mean leaves at least 4× headroom and p99 stays under the budget. A run taken while the browser tab was still rendering beside it reached a p99 of 0.31 ms. That shows host contention, and is why the numbers above were taken on a quiet machine. `verify-motion.mjs` also times 6,000 frames. By default it asserts a mean below 1 ms, which catches gross regressions on a busy machine or in CI. With `MOTION_STRICT_BUDGET=1` it asserts the 0.3 ms budget; use that on a quiet machine.

**After the envelope.** The host was not quiet this time: other agent sessions held it at about 27 % CPU. To compare like with like, the robot folder at 8a8b7d1 was benchmarked in a temporary untracked copy, interleaved with the current one:

| Run | 8a8b7d1 mean / p99 | Now mean / p99 |
| --- | --- | --- |
| 1 | 0.089 / 0.270 ms | 0.064 / 0.175 ms |
| 2 | 0.046 / 0.088 ms | 0.053 / 0.104 ms |
| 3 | 0.043 / 0.080 ms | 0.051 / 0.096 ms |

The envelope pass costs under 0.01 ms per frame. Eleven standalone runs gave a mean of 0.055–0.116 ms. One run taken straight after the production build reached a p99 of 0.323 ms; the rest stayed at 0.113–0.226 ms.

**Allocation.**
- A constructor-counting test subclasses 12 Three.js math classes (Vector2/3/4, Quaternion, Euler, Matrix3/4, Box3, Sphere, Color, Ray, Plane) and finds 0 objects created per frame across 7 states.
- A GC probe over 300,000 frames recorded 48 young-generation scavenges and about 50 B of heap growth per frame, which is one minor GC roughly every 100 s at 60 fps.
- The residual is most likely number boxing at the boundary between vm contexts: the test harness loads every module into its own vm context, which blocks inlining. It was not measured in a browser bundle, where all modules share one realm.
- After the envelope, the probe records 90 scavenges per 300,000 frames, against 48 for 8a8b7d1, with the same net growth of about 48 B per frame. With `limit.ts` spliced into the rig's own vm context the count falls to 54. So the extra collections are doubles boxed on calls across the harness's vm boundary, not garbage the rig makes.
- `shardFrame` indexes its bounds rather than destructuring them, because array destructuring allocates an iterator.

## Known gaps

1. **The proved box is much larger than before.** The rig envelope makes `verify-envelope.mjs` sound again, but its enclosure grows as described under [Motion envelope](#motion-envelope).
   - Every P2 margin it reports is negative: −10.58°, −16.91° and −9.05° with the original padding; −6.73°, −8.35° and −4.18° exact per level.
   - The hard-coded P2 neighbour angles predate this lane and are left for the browser review.
   - Smaller caps would shrink the box but also the motion; that is a design trade-off.
   - History: before the envelope this test failed, and was left unweakened. `envelope-excess.json` keeps that pre-clamp measurement, which is where the caps come from. Its script patched the old proof, so it was removed in af85aa8; to rerun it, check out 8a8b7d1.
2. **Adversarial toggling rests on a limit.** Closing the panel straight after opening it stacks the hop's landing on the bow, and the root eases onto its floor (0.007 below its lowest pose) for a moment. A transition from dismissal to attention can briefly hold a smiling lid near `lidOpen`. Normal sequences stay near the knees; see "Saturation in practice".
3. **Browser sheets predate the envelope**; see [Browser evidence](#browser-evidence).
4. **Reduced motion OFF doesn't restart the loop (render lane).**
   - `controller.ts:529` invalidates only for `presentationChanged || reducedMotion`, so switching reduced motion off leaves the robot parked until some other invalidation. `trackPointer` doesn't invalidate either.
   - The presentation side is correct and tested: its next `advance` returns true.
   - Fix: invalidate when `reducedMotion !== previousReduced`.
5. **Continuous rendering while the robot is visible.** Idle life means `advance()` stays true, so the controller re-renders the whole studio every frame while the robot is on screen. CPU cost for the motion is tiny (above), but GPU cost is a render-lane budgeting decision.
6. **Presenting projector clips.** At 2.0 linear it reads as a white curtain in these dev captures; there is no bloom or tone-mapping headroom yet, and the shards are hard to pick out at this size. Bloom from the render lane decides the final look. `MOTION.projector.presenting` and `MOTION.beam.presenting` in `rig.ts` are the knobs.
7. **Intended behaviour changes**, reflected in tests:
   - an open panel with an idle or dismissal pose now maps to attention;
   - `generating` counts as thinking;
   - `advance()` returns true whenever data is applied and motion is allowed;
   - follow-up: the bob swings about a lifted centre; the tray lags at most 0.004 below its pose and 0.012 above; the ribbon's hard per-axis 28° clamp becomes a soft 20° total-angle cap; the goodbye smile is −0.06 rad; the bow dips 0.004; `createRig` takes the authored pose set.
