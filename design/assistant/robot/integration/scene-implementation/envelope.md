# Robot motion envelope

29 November 2026. The shared-beat rig stays inside its continuous positional enclosure. All 22 binding subtrees also stayed inside their own parent-frame boxes in 18,058 samples of the pinned v03 GLB. The proof covers the placed robot, including the retained tray anchor and legacy projector/shard geometry. Room silhouettes, camera readability and physical-device rendering still require integration review. [Verifier](../../../../../components/studio/scene/robot/verify-envelope.mjs) · [Full numeric result](envelope.json)

## What the rig bounds

The rig combines the authored pose springs, gaze, gestures and idle motion, then eases each local translation and rotation into its binding's limits. Translations have a linear region extending to 80% of the available room and a smooth saturation beyond it. Rotation keeps the axis and eases the total angle from identity. All rotation caps are below 90°. Each translation interval includes 6% of the authored span for overshoot. The ribbon rotates about its attachment, the eyes can squash during a blink, and the tray holds its imported local rest transform even during presentation and on suspension.

| Binding | Shipped at `6f11d6e` | Reviewed base `0001ddc` and production |
| --- | --- | --- |
| Body rotation | 0° | 9° |
| Body Y room below / above authored range | 0 / 0 mm | 30 / 12 mm |
| Left and right mitten Y room | ±3 mm | ±30 mm |
| Left and right mitten rotation | 47° / 64° | 47° / 64° |

The verifier recursively unions geometry and child boxes, including the projector through a full spin and the shard flight extrema. Its padded proof expands every coordinate by `2 sin(θ/2)` times the farthest corner radius. Its tighter proof takes the maximum projection of each box corner over its allowed rotation. Both include numerical padding and apply the placement wrapper once. The proof continues to reserve the historical tray translation interval and 18° cap. The separate rest-pose checks constrain the actual anchor more tightly. [Production caps](../../../../../components/studio/scene/robot/motion/rig.ts)

## Enclosures

Local coordinates are glTF metres. Placed and sampled coordinates are world units. The November 18 row comes from the earlier smoothstep animation and paper cards at `3a8b466`. The November 19 spring-free comparator used by the current verifier has a slightly wider placed box, with minimum `(0.375682, 2.319821, −0.618389)` and maximum `(1.218376, 3.470642, 0.219514)`.

| Version and bound | Minimum X, Y, Z | Maximum X, Y, Z |
| --- | --- | --- |
| November 18 local | −0.203775, −0.299963, −0.198377 | 0.200617, 0.419151, 0.200305 |
| November 18 placed | 0.375774, 2.320059, −0.618389 | 1.218376, 3.470642, 0.219294 |
| Shipped local, padded | −0.467025, −0.488089, −0.461627 | 0.471188, 0.762520, 0.486258 |
| Round 2 local, padded | −0.467025, −0.498347, −0.461627 | 0.471188, 0.762520, 0.486258 |
| Shipped placed, padded | −0.188999, 2.019058, −1.169191 | 1.779989, 4.020032, 0.808130 |
| Round 2 placed, padded | −0.188999, 2.002644, −1.169191 | 1.779989, 4.020032, 0.808130 |
| Shipped and Round 2 placed, exact per level | 0.080081, 2.186005, −0.920465 | 1.522235, 3.670222, 0.513484 |
| Shipped, original 11,400 samples | 0.461020, 2.322962, −0.546228 | 1.136908, 3.450498, 0.155001 |
| Reviewed base, original 11,400 samples | 0.462483, 2.355968, −0.546956 | 1.137892, 3.450498, 0.153261 |
| Production, original 11,400 samples | 0.462483, 2.376151, −0.546956 | 1.137892, 3.450498, 0.153261 |
| Reviewed base, expanded 18,058 samples | 0.462483, 2.355968, −0.554240 | 1.139991, 3.450498, 0.153261 |
| Production, expanded 18,058 samples | 0.462483, 2.376151, −0.554240 | 1.139991, 3.450498, 0.153261 |

The widened body/mitten bounds lowered the padded world floor by 0.016414 units before this lane began. Fixing the immediate settled tray pose raises the sampled floor by 0.020182 units on matched inputs. All sampled world boxes fit both continuous proofs and the historical spring-free comparator.

## Margins

The placement check projects a world AABB from the fixed eye `(−0.7, 2.8, 3.4)` against the approximate P2 neighbour angles. A negative angular gap marks overlapping angular intervals. Actual silhouette clearance is open.

| P2 margin in degrees | TypeForge | Wall lights | Speaker |
| --- | ---: | ---: | ---: |
| November 18 smoothstep proof | −1.972639 | −3.415179 | −0.714601 |
| Shipped padded proof | −10.578768 | −16.908679 | −9.048411 |
| Round 2 padded proof | −10.578768 | −16.908679 | −9.375244 |
| Shipped and Round 2 exact-per-level proof | −6.725239 | −8.346992 | −4.184096 |
| Shipped, original samples | −0.57 | −2.81 | −0.46 |
| Reviewed base, original samples | −0.55 | −2.80 | +0.08 |
| Production, original samples | −0.55 | −2.80 | +0.41 |
| Reviewed base, expanded samples | −0.58 | −2.80 | +0.08 |
| Production, expanded samples | −0.58 | −2.80 | +0.41 |

The earlier author-pair-only wall-light gap was −0.986454511°. The Round 2 import worsened the padded speaker gap by 0.326833°. Adding the harder samples worsens the observed TypeForge gap by 0.03° on both base and production. On identical inputs, the only change at the reported precision is the sampled speaker gap improving by 0.33°. No P2 margin crossed from positive to negative in this lane.

| Eye or marker measurement | Historical reference | Production |
| --- | --- | --- |
| Pupil versus lower lid | The November 18 five-pose proof kept each whole pupil 0.349014 mm above its lid. The shipped rig introduced deliberate downward gaze, smiles and blinks. | Outside a blink the proof guarantees 51.2% of each pupil visible, 1.2 percentage points above the 50% rule. The conservative lower-edge gap is −14.724 mm. At the full 19° blink cap the visibility bound is −21.7%, permitting full closure. |
| Sampled open eyes | Minimum visible share 86.2% over the original drive. Maximum open-lid angle 8.45°. | The expanded drive reaches 77.0% on both base and production, 27.0 points above the rule. Maximum open-lid angle 8.45° against 8.5°. Of 1,142 per-eye blink observations, 96 cross the open-lid cap. |
| Pupil versus eye-white surface | The base also runs the real-mesh gaze probe. | Minimum sampled front clearance is +0.080028 mm for each eye. Disc samples stay over the eye-white footprint outside blinks. |
| Tray radial support | November 18 paper cards reach 112.274828 mm inside a 117.558196 mm inner radius, leaving +5.283368 mm. | The retained shard rest-slot probe reaches 106.815585 mm against the same radius, leaving +10.742611 mm on base and production. The enclosure includes the separate flight extremes. |

## Stress and reproduction

The original drive covers interrupted poses, repeated retargeting, all pointer corners and live blinks. The additional 6,658 samples exercise seven gesture peaks and the two follow-through overshoots. Each peak is calibrated on the live spring and replayed at the crest of the head float with corner gaze and a simultaneous authored root-height change. Both followers cross their targets. All 45 coincidences at 15, 30, 60, 120 and 240 Hz match their calibrated peaks to within one part in 100 million. The drive also includes a 30-second stall followed by an ordinary frame and a sequence of 241 distinct changing frame lengths. Maximum quaternion length error is 4.44 × 10⁻¹⁶.

Run `node components/studio/scene/robot/verify-envelope.mjs --write` to regenerate the numeric result. The lane report includes the matched historical comparison, CI runs, motion parity and benchmark. [Round 2 motion report](../../../direction-round2/r2-motion-report.md)
