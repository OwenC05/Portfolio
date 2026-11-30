# Round 2 motion verification

29 November 2026 · `OwenC05/r2-motion` · base `0001ddcbf2f0b9df5bc74617d164e7a987f97dab` · verified source and envelope `841deda901b55129879c8a470c78d5863a81f1b5`.

The shared beat is the only idle. All ten normal-motion scenarios matched the reviewed prototype exactly at every sampled frame. The tray now keeps its neutral local transform through settlement and reduced motion. The owned verifiers pass **27/27**. The wider CI run still has failures in the controller, robot presentation expectations and assistant harnesses owned by the other lanes.

## What the visitor sees

The head rides a 3.5 s float. At the imported scale of 1.6 its half-amplitude is 0.01875 glTF metres, or 0.03 world units. The body float uses 85% of that amplitude and follows by 0.306 s. The hands use 115% and follow by 0.574 s on the right and 0.707 s on the left. The ribbon's fundamental follows by 0.947 s. The turn and lean complete one cycle in 7 s. The tests measure parent-frame translations and rotations against the waveform at every sample. The whole pose repeats to 1e−10 with gaze held and both samples outside independent blinks.

The coordinator clarified two details of the direction README. With Ask open, the root float, root turn and ribbon keep full amplitude. Head roll and nod, body articulation and both hands keep `SYNC.openShare` (0.4) of their local idle movement. The README's “each part” wording needs that qualification at integration. In reduced motion the historical poses apply to every binding except the permanently fixed `APA_tray`. This also qualifies “exactly as before”. No motion coefficient, beat step or envelope cap changed in this lane. [Round 2 direction](README.md) · [Rig](../../../components/studio/scene/robot/motion/rig.ts)

## Same-motion comparison

The comparator loads the same v03 GLB (SHA-256 `65f1dea3b1d35a748bdfc2089dea0feed1d054cc8b0eb957645ea2d669578a12`) and each tree's own production presentation. Both trees receive the same seed, inputs and timestamps. Each case starts with a clock-sync frame, then records 840 frames at 60 Hz for 14 s. At each frame it compares all ten local position/quaternion/scale components and all sixteen world-matrix elements for every one of the 22 bindings. Gesture edges arrive after 4 s. The no-match gesture contains both a shrug and shakes. The shrug case enters no-match and the shake case retriggers it for a new run. [Reproducible comparator](../../../components/studio/scene/robot/motion/compare-motion.mjs)

| Case | Largest absolute local component difference | Largest absolute world-matrix difference |
| --- | ---: | ---: |
| Closed idle | 0 | 0 |
| Ask open idle | 0 | 0 |
| Held corner gaze (+1, −1) | 0 | 0 |
| Hop | 0 | 0 |
| Think | 0 | 0 |
| Present | 0 | 0 |
| Shrug | 0 | 0 |
| Shake | 0 | 0 |
| Bow | 0 | 0 |
| Nod to the selected source | 0 | 0 |

Run `node components/studio/scene/robot/motion/compare-motion.mjs <exported-base> .` with the lockfile dependencies available to both trees. Exit 0, ten cases passed. Both the base and the historical `6f11d6e45128aa4f5b5d808d055c422c959709b8` reference were exported with `git archive` into temporary directories outside the checkout.

**Immediate settlement is a separate observation.** The base's final copy of authored transforms in `settle()` briefly put the sources tray 14 mm lower, 28 mm forward and pitched 14°. The no-match tray went 12 mm lower, 26 mm forward and pitched 10°. The next animated write corrected it, but reduced motion could hold that transform indefinitely. The production rig keeps the imported tray target on all paths, including the immediate write and the first resumed frame. This coordinator-approved anchor exception is the only change to a published binding outside the parity traces. Four SHA-256 snapshots from the actual reduced-motion output at `6f11d6e` pin the exact position, quaternion and scale of all 21 other bindings for neutral, attention, sources and no-match. A reduced close adopts neutral immediately. For each state the tests vary the pointer over 120 frames and check exact frame-to-frame equality and a stationary clock.

## Gaze

The ±14° yaw and ±9° pitch specify the pointer's **gaze target**. The design describes approximate pointer angles. The envelope documentation separately adds authored pose, gaze, shake, glance and think into a 34° total head cap. The root turn and the head's own idle nod also have separate controls. [Pointer specification](../../studio-refinement/build-v01/specs/motion.md) · [Composite head envelope](../../studio-refinement/build-v01/motion/README.md#motion-envelope)

On the reviewed corner-reversal trace, the pose-relative head reached **14.042611° yaw and 9.480583° pitch**. Subtracting a same-phase, same-pose twin with centred gaze measured **14.042611° yaw and 9.023986° pitch** on that reversal. These are maxima over the trace. The open idle nod contributes up to 0.48°. The small remaining overshoot is the existing gaze spring at damping ratio 0.9. A full reversal permits a factor of `1 + 2 exp(−πζ / √(1−ζ²))`, about 1.00305 times the clamped target. The previous test allowed 1.01 times the target. The replacement uses the tighter spring bound, and checks both settled endpoints within 1e−7 rad on neutral, below the composite envelope's knee. No production gaze change was necessary.

## Envelope and frame times

All **18,058** observed states fit both continuous world enclosures, the old spring-free comparison box, and the exact-per-level parent-frame bounds of all 22 binding subtrees. The 45 calibrated coincidences place each of the seven gesture peaks and each follower's overshoot on top of the idle crest at 15, 30, 60, 120 and 240 Hz. Corner gaze and an authored root-height transition run at the same time. Both followers cross their targets. The smallest peak/calibration ratio was 0.9999999999991841. Each run also interrupts a fresh hop with a 30 s stall, then advances an ordinary frame. A further 241 changing steps span 1/240 through 1/15 s. The observed transforms were finite throughout. [Proof, old and new boxes, and every margin](../robot/integration/scene-implementation/envelope.md) · [Numeric result](../robot/integration/scene-implementation/envelope.json)

| P2 margin in degrees | TypeForge | Wall lights | Speaker |
| --- | ---: | ---: | ---: |
| Shipped padded proof | −10.578768 | −16.908679 | −9.048411 |
| Reviewed and production padded proof | −10.578768 | −16.908679 | −9.375244 |
| Shipped, reviewed and production exact-per-level proof | −6.725239 | −8.346992 | −4.184096 |
| Reviewed, original / expanded samples | −0.55 / −0.58 | −2.80 / −2.80 | +0.08 / +0.08 |
| Production, original / expanded samples | −0.55 / −0.58 | −2.80 / −2.80 | +0.41 / +0.41 |

The prototype's wider body/mitten envelope lowered the padded world floor by 0.016414 units and worsened the historical padded speaker margin by 0.326833°. The expanded drive worsens the observed TypeForge margin by 0.03° and the minimum open-pupil share from 86.2% to 77.0% on **both** trees. For that comparison the same expanded verifier ran on the archived prototype with only the two new fixed-tray assertions omitted. On matched inputs no P2 or eye margin deteriorated in production. The sampled speaker margin gained 0.33°. The conservative angular overlaps still need silhouette review by integration.

The original five-pose model had +0.349014 mm pupil/lid separation. The gaze/blink model already shipped a half-visible-pupil rule. Its continuous bound is 51.2% outside blinks, a 1.2 percentage point margin. The lower-edge bound is −14.724 mm with the lid open, and the full blink bound permits closure. Minimum sampled pupil-to-white front clearance is +0.080028 mm per eye. The retained rest-slot radius test leaves +10.742611 mm, compared with +5.283368 mm in the old paper-card model.

At matched timestamps through all six semantic edges, the maximum 30/60 Hz differences were **1.007 mm** of body translation and **1.417 mm** of hand translation, with test limits of 1.1 and 1.5 mm. Across all bindings the worst translation was 4.227 mm at the ribbon's pivot, the worst rotation 4.7433° at a mitten, and the largest scale-vector difference 1.53e−12. Their limits are 4.3 mm, 4.8° and 1e−9. The comparison includes the fast beat edges, whose discrete target changes can land a frame apart.

The public `RobotPresentation.time` reports active motion seconds. A settle or reduced-motion interval holds its phase, and the first resumed frame only synchronises the timestamp. A 30 s gap in an already running presentation contributes 0.1 s once. The clock test checks both cases and compares the head's world height with the glow's sine phase, including the exact crest and the wake-up envelope. [Clock contract](../../../components/studio/scene/robot/types.ts)

## Assertion changes

| Old assertion | Replacement and reason |
| --- | --- |
| Bob half-span 0.0225..0.030001 world units and three to five crossings in 14 s | Four complete beat waveforms at 60 Hz, with the 3.5 s period, per-part amplitude and phase checked in rig units to 1e−10. |
| Root roll 2.2..2.5° and yaw 3.5..4° on separate 6–7 s periods | A level root, 3.5° turn, head and body lean on precisely two beats, independent one-beat nod and body pitch. Repetition covers all bindings outside blinks. |
| Tray drift above/below rest and lag opposite the bob on over 80% of moving samples | Exact neutral translation, quaternion and scale during idle, gestures, settlement, reduced motion and the first resumed frame. The ring has become a fixed local anchor. |
| One mitten's drift lies within broad angular bands, and ribbon angular span exceeds 2° | Both hands' staggered height, splay and swing, plus the ribbon's fundamental, harmonic, local axes and pivot. The published body/hand trajectories must follow the two specified springs on a hop and bow. |
| Ask moves on at least 238 of 239 successive frames | Every waking frame changes, then each open waveform is measured against its specified full amplitude or 40% share. |
| Head's combined pose used for gaze range | Isolated gaze contribution, settled endpoints and the tighter reversal bound described above. Pupil lead, camera aim, clamped out-of-range inputs, return to idle and seeded eye checks still run. |
| Presenting tray tips more than 2.5° | Both presentations keep the tray exactly at rest on every sample. The existing positive mitten-opening and projector checks still run. |
| Settled poses adopted the authored tray target | The fixed tray is checked separately. Every other moving part still adopts the authored pose. The tests inspect every scalar, translation and rotation spring's zero velocity, including both active follow springs and their exact rest targets. |
| Reduced poses checked against the current authored table | Historical digests, exact frames, live toggles and explicit tray exception in addition to the authored-pose checks. |

The soft-limit negative control, extreme-target sensitivity test, independent blink/saccade schedule checks, allocation guard and existing timing budgets remain active. [Motion tests](../../../components/studio/scene/robot/verify-motion.mjs) · [Envelope tests](../../../components/studio/scene/robot/verify-envelope.mjs)

## CI matrix

Windows, Intel Core i7-11800H, Node 24.21.0, npm 11.19.0, locked dependencies and `NEXT_TELEMETRY_DISABLED=1`. The baseline used the full archive, including `design/`. Each checkout had a single `.next` writer. The assistant matrix command uses `&&`, so its combined exit was 1 on both trees. The retrieval command was also run separately on each tree to obtain its result.

| Command | Base exit and counts | Final exit and counts |
| --- | --- | --- |
| `npm ci` | 0 · 396 packages added, 397 audited | 0 · 396 added, 397 audited |
| `npm run typecheck` | 0 · route typegen and TypeScript passed, 0 errors | 0 · both passed, 0 errors |
| Studio matrix command below | 1 · 165 passed, 80 failed / 245 | 1 · 174 passed, 76 failed / 250 |
| `npm run test:assistant` | 1 · 139 passed, 20 failed / 159 | 1 · 139 passed, 20 failed / 159 |
| `npm run eval:assistant` | 0 · 17/17 retrieval fixtures, recall@4 1.0 | 0 · 17/17, recall@4 1.0 |
| `npm run lint` | 0 · 0 errors, 2 StudioShell font warnings | 0 · same 2 warnings, 0 errors |
| `npm run build -- --no-lint` | 0 · 16/16 static pages | 0 · 16/16 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 · 30 JS files, 1,737,290 raw / 509,627 gzip / 433,421 Brotli bytes | 0 · 30 files, 1,735,799 raw / 509,156 gzip / 432,921 Brotli bytes |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

| Studio file | Base pass / fail | Final pass / fail |
| --- | ---: | ---: |
| Controller | 12 / 74 | 12 / 74 |
| Pilot | 21 / 0 | 21 / 0 |
| Full kit | 72 / 0 | 72 / 0 |
| Render | 13 / 0 | 13 / 0 |
| Types | 1 / 0 | 1 / 0 |
| Robot | 13 / 2 | 13 / 2 |
| Cleanup | 15 / 0 | 15 / 0 |
| Motion | 17 / 4 | 26 / 0 |
| Envelope | 1 / 0 | 1 / 0 |

The isolated motion/envelope pair ran with `node --test --test-concurrency=1` and exited 0 with 27 passed, 0 failed. The standalone envelope regeneration exited 0. The two outstanding robot assertions expect the authored sources/no-match tray transform (`r2-look`). Of the 74 controller failures, 73 reject the `./robot/proto-look` import and one mutation test fails through the same fixture setup (`r2-camera`). The assistant failures are 19 missing `window.dispatchEvent` implementations in the experience harness and one missing `useEffect` in the shell harness (`r2-shell`). No cases were skipped or cancelled.

## CPU and allocation

`node --expose-gc components/studio/scene/robot/motion/bench-motion.mjs` exited 0 on both trees. It uses the real GLB, a camera, a moving pointer and four sources, with 3,000 warm-up and 20,000 timed frames. The allocation probe drives another 300,000 frames with a fixed pointer. All three candidate timings used the identical production rig during verifier work.

| Run | Mean ms | p50 ms | p99 ms | Max ms | GC events | Net heap change / bytes per frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Base | 0.06649 | 0.05920 | 0.13050 | 0.51120 | 92 | 8,550,720 B / 28.50 B |
| Candidate, first run | 0.06009 | 0.05470 | 0.12020 | 0.51560 | 89 | 11,045,952 B / 36.82 B |
| Candidate, second run | 0.06716 | 0.05720 | 0.13450 | 4.38960 | 89 | 10,949,760 B / 36.50 B |
| Final | 0.05541 | 0.05440 | 0.09690 | 0.41310 | 89 | 10,848,336 B / 36.16 B |

The final mean was 0.05541 ms versus the base's 0.06649 ms. The individual runs show the variation on this shared host. The constructor-counting check covers 12 Three.js math classes across seven states and found zero constructions in `advance`, `setPointer` and `readAnchors`. The hot rig reuses its scalar fields and scratch objects. The VM benchmark recorded garbage collections on both runs, so its net heap readings cannot establish zero total JavaScript allocations. The budget remains 0.3 ms mean on a quiet host and 1 ms mean for the CI smoke check. These are CPU measurements from Windows. Browser/GPU timing, visual acceptance and room clearance belong to integration.

## Local commits and ownership

- `db33363` — production rig, fixed tray and public clock documentation.
- `4f73e51` — comparison driver, motion regressions and per-binding stress verification.
- `841deda` — fresh per-frame mesh extents, updated enclosure proof receipt and margins.
- `docs(studio): report round 2 motion verification` — this report, the branch tip at handoff.

All code and envelope edits are in the motion lane's assigned paths. The requested report is the only additional path. There was no asset export, dev server, push or visual change requiring a new design choice.
