# Round 2 robot look and hologram

30 November 2026. `OwenC05/r2-look` at `81baeb1`, based on `0001ddc`. The toon shading, amber eyes, six outlines and warm invitation use the reviewed values. The hologram projects from the body tip. Its current colour is still cyan.

All 74 requested checks passed with these nine files over the completed motion lane at `0b51406`. Its separate motion and envelope suites passed all 27 checks. The standalone look branch exposes the old rig's tray-settle defect in three strict tests. The coordinator joins motion first.

## Implementation and ownership

- `readProtoOptions(search)` returns the frozen base defaults for any input. The look reads neither the URL nor a frame-tracing global. The controller-facing signatures are preserved.
- The GLTF parser registers decoded geometries, intermediate materials and final materials with the request's `RobotResources` ledger. The parser owns them through a swap. A second ledger owns the look's four toon paints, two eye-material clones, outline and two disc materials, toon ramp, radial mask, shared plane and nine scene nodes. The six hulls borrow the source mesh geometry. Teardown restores the original material identities and tray visibility and releases all look identities once. A failed attachment runs the same cleanup.
- The warm edge, halo and point light share one scalar. At rest its range is 0.62–1.00. It peaks one quarter of the way through `SYNC.beat`, with the rising head, and repeats each 3.5 s. Attention approaches 1.90 with the prototype's exponential rate of 7/s. Reduced motion holds the midpoint, 0.81, even when attention changes. This implements the lane's fixed-level requirement. The prototype could snap between two levels on hover in reduced motion.
- `update` reuses the centre, camera direction, mesh transforms and scalar state. Tests exercise frame updates in idle, attention, reduced motion and Ask, with counted Three constructors and checks on allocation expressions in the hot method.
- `APA_tray` stays attached with its original geometry and bounds. Hiding that subtree also keeps it out of opaque picking. The projector's frame carries the rig's brightness to the tip. Four source frames retain the rank, visibility, position, scale and brightness that the presentation, picker and motion verifier read. The projector frame and shared shard frame each carry one 12-byte origin, an empty index and no drawable faces. This preserves finite bounds for the envelope without generating a ring, dashes, curtain or shards.
- Each solved hologram layout owns its origin. The stage maintains one reusable live tip for both launch and thread drawing. On both axes the tip is 84% from the head to the tray anchor. The thread detour turns up below the mittens, 28% of the span above the tray anchor. The existing card clearance, including the conservative phone silhouette, and the 180 ms lead-in and 90 ms stagger are preserved. Short windows still use the fixed stack with no threads.

## Light layers

In the installed Three.js r187, `WebGLRenderer.js` lines 1877–1891 test the light object's mask against the **camera's** mask before collecting it for that pass. The light list is shared by the pass's lit meshes. The live-only mask on the hulls, both discs and the light is set before attachment. The test constructs a module instance with live layer 3 and exercises room-only, live-only and combined cameras without the controller's subtree watcher.

The production post-processing path renders the cached room with `ROOM_LAYER` and the robot with `LIVE_LAYER` in `components/studio/scene/render/pipeline.ts` lines 628 and 661. Every timed window below recorded zero additional room renders. The direct-render fallback uses the combined camera. Eligible room surfaces can receive the point light on that path, which draws the room directly.

## Geometry and robot draws

Counts below come from a settled desktop render on the real renderer. They count actual submitted draws, including both passes of a double-sided transparent material, and distinct material identities that issued a draw. Ask is open with no question in the middle column. The last column uses the same local question starter and three returned passages on all three revisions. The shipped build ran from a temporary `git archive 6f11d6e` export.

| Revision | Idle draws / triangles / materials | Ask | Ask with three sources |
| --- | ---: | ---: | ---: |
| Shipped `6f11d6e` | 23 / 39,500 / 8 | 23 / 39,500 / 8 | 29 / 39,608 / 11 |
| Reviewed base `0001ddc` | 26 / 49,858 / 8 | 27 / 49,860 / 9 | 27 / 49,860 / 9 |
| Look `81baeb1` | 26 / 49,858 / 8 | 27 / 49,860 / 9 | 27 / 49,860 / 9 |

The unmodified export contains 21 mesh primitives, 37,676 triangles and seven authored materials. At the look revision, 19 authored meshes submit 36,528 triangles. The six outline draws add 13,328 triangles, the halo adds two and the open tip adds two more. All four source markers can change state without submitting a shard draw. Relative to the shipped idle robot, the final idle robot submits three more draws and 10,358 more triangles. Active robot submissions match the reviewed prototype.

| Hidden GLB node | POSITION bytes | NORMAL bytes | Index bytes | Total geometry bytes | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| `APA_tray`, brass | 4,632 | 4,632 | 4,608 | 13,872 | 768 |
| `APA_tray_glow`, inset | 4,608 | 4,608 | 2,280 | 11,496 | 380 |
| Combined | 9,240 | 9,240 | 6,888 | **25,368** | **1,148** |

The six exclusive, contiguous BIN buffer views 53–58 account for the 25,368 bytes. The count excludes JSON and node metadata and does not predict compressed transfer savings. The same 673,144-byte GLB is present at all three revisions, SHA-256 `65f1dea3b1d35a748bdfc2089dea0feed1d054cc8b0eb957645ea2d669578a12`. A future re-export would need to preserve or replace the bounds the rig uses to derive the tray anchor.

## Thirty-second browser windows

Chrome 158.0.8127.38, headless on Windows, reported `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A60) Direct3D11 vs_5_0 ps_5_0, D3D11)`. Both builds ran in production mode on 127.0.0.1:4322. The CSS viewports were 1440 × 900 and 390 × 844, both at DPR 1 with motion enabled. The phone-size run used the same Windows GPU. Each 30-second window began after the room or the empty Ask view had settled.

Build IDs were `-Yz9eqgI_YFWgo8SxO4qz` (shipped), `ven_xhRebMiIg3ZRJJhNA` (base) and `G-jDahOgrWk-ROfVPTcSC` (final). The controller reset `renderer.info` once before the full frame. A browser-side observer recorded its counters when `data-studio-render-count` changed. A separate single-frame probe around `renderBufferDirect` measured actual per-robot contributions for the preceding table. All measured views used the `post` render path.

Rendered intervals are elapsed wall time between successive submitted canvas frames. GPU elapsed times bracket all passes from the controller's renderer reset to the completed canvas update using `EXT_disjoint_timer_query_webgl2`, sampling every 30th rendered frame. Only available, non-disjoint queries are counted. Each pair below is median / p95 in milliseconds.

| Revision | View | State | Seconds | Frames | Calls / triangles per frame | Render interval ms | GPU ms | GPU samples | Room redraws |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Shipped | 1440 × 900 | Idle | 30.01 | 1,800 | 34 / 39,511 | 16.70 / 17.60 | 4.60 / 6.44 | 60 | 0 |
| Shipped | 1440 × 900 | Ask | 30.00 | 1,800 | 34 / 39,511 | 16.70 / 17.50 | 4.43 / 5.12 | 60 | 0 |
| Shipped | 390 × 844 | Idle | 30.00 | 0 | 0 total | — / — | — / — | 0 | 0 |
| Shipped | 390 × 844 | Ask | 30.00 | 1,798 | 34 / 39,511 | 16.70 / 17.80 | 1.89 / 3.42 | 60 | 0 |
| Look | 1440 × 900 | Idle | 30.00 | 1,799 | 37 / 49,869 | 16.70 / 18.50 | 4.75 / 6.06 | 60 | 0 |
| Look | 1440 × 900 | Ask | 30.01 | 1,800 | 38 / 49,871 | 16.70 / 17.90 | 5.41 / 6.75 | 60 | 0 |
| Look | 390 × 844 | Idle | 30.01 | 0 | 0 total | — / — | — / — | 0 | 0 |
| Look | 390 × 844 | Ask | 30.01 | 1,800 | 38 / 49,871 | 16.70 / 17.40 | 1.54 / 1.86 | 60 | 0 |

On the phone-size idle view the robot was outside the camera frustum and the controller switched to on-demand rendering. Both 30-second windows submitted zero frames, so no interval or GPU percentile exists. These are settled-window observations on this machine. They exclude initial loads, camera moves, query/card-launch transitions and physical phone performance.

After the final phone run, `WEBGL_lose_context` produced exactly one disposal event for each of the 21 look identities and detached all nine nodes. Reloading the route with a fresh context produced six hulls, one warm halo, one point light and one tip. The CPU tests additionally inject a separate failure into every look detach and disposal, all faults together, and a throw partway through attachment.

At 1440 × 900 and DPR 1, a separate GPU-canvas readback compared the base and final builds with reduced motion enabled and attention off. Each crop extends 1.85 head-to-tray spans around the halo centre and excludes HTML overlays. The idle robot matched the prototype in **228,484 of 228,484 pixels** and the empty Ask view matched in **456,300 of 456,300 pixels**.

Local evidence is in `%TEMP%/portfolio-r2-look-72688c5814`. The per-frame counters and hardware samples are in `shipped-timed-measure.json` and `candidate-measure.json`. The prototype draw counts are in `base-measure.json`. `pixel-comparison.json` records crop coordinates and RGB hashes. The lane's server and Chrome processes stopped, and port 4322 had no listener at handoff.

## CI matrix

The lane base was measured before any source edit. The final run used source commit `81baeb1`. Both used the committed lockfile, Node 24.21.0 and npm 11.19.0 on Windows. Studio files ran sequentially. Typegen and the production build had exclusive access to this checkout's `.next`.

| Command | Base `0001ddc` | Final `81baeb1` |
| --- | --- | --- |
| `npm ci` | exit 0 · 396 added, 397 audited | exit 0 · 396 added, 397 audited |
| `npm run typecheck` | exit 0 · 0 errors | exit 0 · 0 errors |
| Studio CPU command below | exit 1 · 165 pass / 80 fail | exit 1 · 170 pass / 81 fail |
| `npm run test:assistant` | exit 1 · 139 pass / 20 fail | exit 1 · 140 pass / 20 fail |
| `npm run eval:assistant` | exit 0 · 17/17 fixtures, 12/12 supported topics | exit 0 · 17/17 fixtures, 12/12 supported topics |
| `npm run lint` | exit 0 · 0 errors, 2 font warnings | exit 0 · 0 errors, 2 font warnings |
| `npm run build -- --no-lint` | exit 0 · 16/16 static pages | exit 0 · 16/16 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` (raw / gzip / Brotli, all routes) | exit 0 · 30 files · 1,737,292 / 509,619 / 433,355 B | exit 0 · 30 files · 1,733,487 / 508,268 / 432,088 B |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The CI compound command `npm run test:assistant && npm run eval:assistant` exits 1 on the first command in both runs. The evaluation was executed independently to retain its result. Both lint warnings are the imported font stylesheet in `app/studio/StudioShell.tsx` line 197. The static-JavaScript script measures the conservative all-route file total. No cap changed.

| Suite or failure | Base | Final standalone | Motion export with nine final look files |
| --- | --- | --- | --- |
| Robot | 13/15 pass | 13/16 pass | 16/16 pass |
| Cleanup | 15/15 pass | 20/20 pass | 20/20 pass |
| Hologram layout and stage | 37/37 pass | 38/38 pass | 38/38 pass |
| Controller | 74 fail | Same 74 fail | Camera lane owns the `./robot/proto-look` harness import and dependent mutation check |
| Motion and envelope | 4 motion failures | Same 4 motion failures | All 27 pass |
| Other assistant tests | 20 fail | Same 20 fail | Shell lane owns the 19 missing `window.dispatchEvent` cases and one missing `useEffect` case |

The four old motion assertions cover idle and trailing motion, gaze limits, the first frame after settle and the tray tilt during a presentation beat. The real standalone rig can write an authored sources pose back into the tray during `settle()`. On initial four-hit adoption its local Y/Z become −0.241554782 / 0.027132733 with 14° tilt. Rest is −0.227554783 / −0.000867266 with no tilt. In the joined export the exact rest position, quaternion and scale held through adoption, animation, interruption, settle and reduced motion.

The motion export came from `git archive OwenC05/r2-motion` at `0b51406b8e269a9bb22ee016bee616c71f7b29ae`. The nine paths in the implementation commits were copied over it. The four required files ran with `node --test --test-concurrency=1`, exit 0, 74 passed. The separate `verify-motion.mjs` and `verify-envelope.mjs` run exited 0, 27 passed. An intermediate single empty buffer produced infinite bounds in the envelope verifier and broke two marker-interface checks. The retained origin points fixed all three before the final run.

## Assertion changes

- `verify-robot.mjs` keeps the same exact-target tolerances on every other moving binding. In the two adoption/settle tests, `APA_tray` now uses the decoded neutral position and quaternion. A further sweep checks exact position, quaternion and scale at each frame across all target states.
- The selected shard geometry-radius check previously transformed retired quad vertices with an artificial lift. Its replacement checks all four real selected states, the same 0.11755819618701935 m radial bound, the exact selected/rest scale, the origin-only position buffer, empty index and invisible material. The existing hit identity, order and frame-motion assertions still run.
- `verify-cleanup.mjs` keeps the original distinct-resource, shared-shard, detach, independent-fault and exactly-once assertions for the projector and shards. It adds geometry and node-disposal checks, look ownership, independent faults, restoration, re-creation and partial setup coverage.
- Layout and stage tests that expected `robot.tray`, SVG `M885 540`, or the bobbed `M885 548` now expect the explicit tip interpolation, `M886.3 511.2` and `M886.3 519.2`. The card launches at the unrounded (886.28, 511.2). All three strokes share that origin. Routed curves still meet their card edges and avoid the body at 200 samples per segment. Bezier endpoints, direction, detours and plain direct-curve controls remain covered. Desktop, compact and short views retain their card clearance assertions. The compact sweep includes the expanded card and the short stack also checks that it has no launch or threads.
- The historic inequality comparing card launch ages to the retired visual shard peak was removed. Exact four-rank launch arrays remain 0/90/180/270 ms for in-place and 180/270/360/450 ms for orbit. The phone silhouette still reserves the old rim footprint as part of the reviewed card placement.
- Existing colour and contrast tests were preserved. New colour assertions apply only to the robot's toon material and lamp eyes.

## Ask colour inventory

Line numbers below refer to source `81baeb1`. The inventory includes glass, text, thread, focus, error-state, fallback, mask and inherited colours. The owner can choose the warm palette independently.

### Runtime scene and stage

- `components/studio/scene/robot/cards.ts` lines 5–6 define `HOLO_CORE = '#7FF3FF'` and `UNLIT_FRAME = 0x000000`. The latter initialises a scalar brightness channel.
- `components/studio/scene/robot/proto-look.ts` line 23 derives `TIP_COLOUR` from `HOLO_CORE`, replacing the duplicate `#7FF3FF` on line 39 of the imported prototype. Line 24 defines `UNLIT_DISC = 0x000000`. Lines 26–27 define the shared radial alpha mask's four white stops at 0, 0.28, 0.6 and 1 with alpha 1, 0.55, 0.14 and 0. Line 22 defines the robot's independent warm light in linear RGB (1, 0.5, 0.16).
- `components/studio/assistant/StudioAssistantPanel.tsx` lines 439 and 454–472 attach the stylesheet classes to the stage, glow stroke, core stroke, flow and spark. The JSX supplies no colour literals. The holo layout/stage modules supply geometry, dash offsets and opacity.

### `components/studio/assistant/assistant.module.css`

The stage's named definitions are on lines 58–65 in the order core, edge, deep, glass, card fill, glow, text and dim text. The table gives every colour literal and named palette use throughout the file, including the Ask entry.

| Value | Lines |
| --- | --- |
| `#7ff3ff` | 12, 41, 51, 58, 291, 623 |
| `#f4ead8` | 21 |
| `rgba(24, 22, 19, 0.92)` | 22 |
| `rgba(54, 211, 230, 0.32)` | 23 |
| `rgba(0, 0, 0, 0.28)` | 26 |
| `rgba(64, 226, 255, 0.12)` | 27, 677 |
| `rgba(64, 226, 255, 0.85)` | 42 |
| `#e9fdff` | 46, 64 |
| `rgba(127, 243, 255, 0.6)` | 47 |
| `#36d3e6` | 59 |
| `#0b5e69` | 60 |
| `rgba(10, 34, 42, 0.62)` | 61 |
| `rgba(8, 28, 35, 0.88)` | 62 |
| `rgba(64, 226, 255, 0.45)` | 63 |
| `#a6e7ee` | 65, 629 |
| `var(--holo-text)` | 74, 133, 490, 588, 822 |
| `var(--holo-core)` | 97, 265, 359, 448, 507, 526, 574, 668, 710 |
| `currentColor` | 118 |
| `rgba(54, 211, 230, 0.6)` | 131, 815 |
| `rgba(233, 253, 255, 0.11)` | 135 |
| `transparent` | 135, 158, 174, 190, 194, 354, 371, 447, 449, 589, 671, 701, 783 |
| `var(--holo-glass)` | 136 |
| `rgba(64, 226, 255, 0.22)` | 138 |
| `rgba(0, 0, 0, 0.38)` | 139 |
| `rgba(233, 253, 255, 0.24)` | 140 |
| `rgba(64, 226, 255, 0.08)` | 141 |
| `rgba(233, 253, 255, 0.1)` | 158, 671 |
| `var(--holo-card-fill)` | 159 |
| `rgba(127, 243, 255, 0.05)` | 173 |
| `rgba(255, 128, 214, 0.6)` | 191 |
| `rgba(127, 243, 255, 0.95)` | 192 |
| `rgba(255, 226, 140, 0.55)` | 193 |
| `#000` | 198, 199, 202, 203 |
| `rgba(7, 24, 30, 0.92)` | 222 |
| `rgba(64, 226, 255, 0.28)` | 259 |
| `#ffffff` | 275, 289 |
| `rgba(54, 211, 230, 0.22)` | 328, 780 |
| `var(--holo-text-dim)` | 332, 376, 421, 518, 533, 638, 720, 740, 753 |
| `rgba(54, 211, 230, 0.35)` | 352 |
| `rgba(54, 211, 230, 0.16)` | 358, 630 |
| `rgba(54, 211, 230, 0.45)` | 371, 783 |
| `rgba(127, 243, 255, 0.38)` | 386, 568 |
| `rgba(26, 110, 122, 0.9)` | 390 |
| `rgba(10, 70, 80, 0.92)` | 391 |
| `rgba(10, 72, 82, 0.92)` | 405 |
| `rgba(54, 211, 230, 0.18)` | 436 |
| `var(--holo-glow)` | 451, 716, 903 |
| `rgba(255, 160, 160, 0.55)` | 464 |
| `rgba(58, 12, 20, 0.82)` | 466 |
| `#ffe8e8` | 470 |
| `#f7d3d3` | 476 |
| `rgba(127, 243, 255, 0.45)` | 489 |
| `rgba(3, 20, 25, 0.55)` | 491 |
| `rgba(20, 70, 80, 0.85)` | 508 |
| `rgba(127, 243, 255, 0.28)` | 549 |
| `rgba(54, 211, 230, 0.2)` | 560 |
| `rgba(3, 18, 23, 0.72)` | 570 |
| `rgba(127, 243, 255, 0.4)` | 575 |
| `#93d3db` | 597 |
| `#02161b` | 622 |
| `#2bb8c9` | 623 |
| `rgba(64, 226, 255, 0.35)` | 624 |
| `rgba(6, 22, 28, 0.95)` | 672 |
| `rgba(64, 226, 255, 0.38)` | 674 |
| `rgba(0, 0, 0, 0.45)` | 675 |
| `rgba(233, 253, 255, 0.3)` | 676 |
| `rgba(54, 211, 230, 0.26)` | 685 |
| `rgba(0, 0, 0, 0.32)` | 686 |
| `rgba(127, 243, 255, 0.9)` | 706 |
| `rgba(20, 90, 102, 0.75)` | 802 |
| `rgba(127, 243, 255, 0.65)` | 803 |
| `rgba(7, 24, 30, 0.94)` | 817 |

### `app/studio/studio.module.css`

The shell supplies the entry's inherited cream and plate on lines 11 and 15. Its full-size Ask dialog and backdrop supply the following colours.

| Value | Lines |
| --- | --- |
| `#f4ead8` | 11 |
| `rgba(24, 22, 19, 0.92)` | 15 |
| `#7ff3ff` | 753 |
| `#e9fdff` | 763 |
| `transparent` | 764 |
| `rgba(11, 15, 22, 0.06)` | 773 |
| `rgba(11, 15, 22, 0.34)` | 774 |

### `app/studio/proto.module.css`

The pre-existing warm invitation paints the robot tag and phone Ask entry. These colours are relevant when matching the open panel to its entry.

| Value | Lines |
| --- | --- |
| `#ffb968` | 16 |
| `rgba(255, 185, 104, 0.62)` | 187, 217, 218, 229, 388 |
| `#ffe7c4` | 189, 389 |
| `rgb(33, 23, 13)` | 190, 390 |
| `rgba(255, 160, 70, 0.32)` | 192 |
| `rgba(0, 0, 0, 0.42)` | 193, 249, 393 |
| `var(--p-lamp)` | 237, 246, 399 |
| `rgba(255, 170, 80, 0.9)` | 238, 400 |
| `#ffdcae` | 244 |
| `#2a1a08` | 245, 255 |
| `rgba(255, 170, 80, 0.6)` | 248 |
| `rgba(255, 160, 70, 0.28)` | 392 |

### Recorded design values and test copies

`design/studio-refinement/plan-v01.md` lines 42–48 record the earlier core `#7FF3FF`, edge `#36D3E6`, deep `#0B5E69`, glass `rgba(10, 34, 42, 0.62)`, glow `rgba(64, 226, 255, 0.45)`, text `#E9FDFF` and dim text `#A6E7EE`. The retired projector's `#7FF3FF` also appears in `design/studio-refinement/build-v01/specs/motion.md` line 127 and `design/studio-refinement/build-v01/motion/README.md` lines 19 and 110.

`tests/assistant/holo-layout.test.cjs` uses white [255, 255, 255] and amber [255, 178, 94] backdrop fixtures at lines 483 and 485. Lines 506–511 contain the input/error fills and text copies `rgba(3, 18, 23, 0.72)`, `#93d3db`, `rgba(58, 12, 20, 0.82)`, `#ffe8e8` and `#f7d3d3`. The expanded-fill matcher at line 531 contains the RGB triplet (6, 22, 28). Line 571 retains the existing `#7ff3ff` core assertion. `components/studio/scene/robot/verify-motion.mjs` line 653 also retains its historical `#7FF3FF` assertion. These are existing checks the palette owner will encounter.

## Handoff

- `aa2f4ae` ships the single look, cleanup ledger, frame carriers and strict robot verifiers.
- `aad9503` switches layout, card launch and threads to the projected tip and pins the three layout families.
- `81baeb1` preserves finite source-frame bounds without drawable triangles.
- `docs(studio): record robot look verification and frame costs` contains this report. All commits are local.

The nine source and test paths are `components/studio/scene/robot/{cards.ts,proto-look.ts,resources.ts,verify-cleanup.mjs,verify-robot.mjs}`, `components/studio/assistant/holo/{layout.ts,stage.ts}` and `tests/assistant/{holo-layout.test.cjs,holo-stage.test.cjs}`. The report is the only other tracked file in this lane.

The coordinator owns the palette decision, full four-lane join and independent visual approval. The benchmark covers one headless Windows GPU and two window sizes. Physical phone timing, fallback-path timing and final integrated release acceptance remain open.
