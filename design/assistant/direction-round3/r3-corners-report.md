# Squarer monitor corners

The coordinator chose **0.014 world units** for all four monitor housings after comparing the original corners with 0.008, 0.014 and 0.020. The centre and raised screens now have a continuous black edge around the bronze at the corners. [Four-way close-up](r3-corners/corner-comparison.webp)

## Geometry

The dimensions and radii below follow each monitor’s local width, height and depth axes, in world units. The original unit box scaled its 0.07 radius along each axis. The new housing is built at its final dimensions with two rounding segments and a uniform radius.

| Monitor | Housing width × height × depth | Previous radius X × Y × Z | Chosen radius X × Y × Z |
| --- | --- | --- | --- |
| Centre · Dissertation | 1.94 × 1.12 × 0.10 | 0.1358 × 0.0784 × 0.0070 | 0.014 × 0.014 × 0.014 |
| Left · Application Copilot | 0.86 × 1.40 × 0.10 | 0.0602 × 0.0980 × 0.0070 | 0.014 × 0.014 × 0.014 |
| Right · TypeForge | 0.86 × 1.40 × 0.10 | 0.0602 × 0.0980 × 0.0070 | 0.014 × 0.014 × 0.014 |
| Raised · Research | 1.35 × 0.79 × 0.10 | 0.0945 × 0.0553 × 0.0070 | 0.014 × 0.014 × 0.014 |

The border is inset 0.019 on both axes and the screen is inset 0.030. Their corners therefore clear the start of the housing’s bevel by 0.005 and 0.016 respectively. Rays through all sixteen bronze corners and all sixteen screen corners hit the black housing. The same test measures the front and rear depth, all four silhouettes and the two depth-edge profiles on each housing. [Monitor construction](../../../components/studio/scene/build-studio.ts) · [Geometry regression](../../../components/studio/scene/verify-controller.mjs)

The black material and its shadow settings previously drew 19 rounded pieces in one instanced draw. The four dimensioned housings now share that draw with the other 15 pieces through one static mesh, assembled when the room is built. The batch still draws 5,700 triangles. Its position, normal and UV buffers total 547,200 bytes. The former batch used 1,216 bytes of instance matrices with the shared unit geometry. The scene owns the new geometries through its usual disposal ledger. [Batch construction](../../../components/studio/scene/resources.ts)

A CPU comparison of the scene builders at both revisions matched the transforms, indices, positions, normals and UVs of all 488 other procedural meshes before batching. After baking the 15 other pieces in the black batch, all 13,500 vertices matched their original world positions within 0.00000027 units. Their normals matched within 0.00000005 and their UVs were identical. The comparison used the imported-prop path with an empty stand-in for the door and lamp. The browser checks below loaded the real assets.

## Room captures

| Viewport | Original | Chosen radius |
| --- | --- | --- |
| Desktop · 1440 × 900 | [Before](r3-corners/desktop-before.webp) | [After](r3-corners/desktop-after.webp) |
| Phone · 390 × 844 | [Before](r3-corners/phone-before.webp) | [After](r3-corners/phone-after.webp) |

Both pairs use the resting camera and reduced-motion screen stills, captured as lossless WebP at DPR 2. The coordinator re-encoded the captures for this record as lossy WebP, at quality 85 for the rooms and 90 for the close-ups, to keep the branch small. The lossless originals, 3.7 MB per desktop capture, stay in the lane's commit `6cdeddd`, which was not merged. The site caps the WebGL buffer at DPR 1.5. For the comparison, the camera eye stays fixed and a sixfold optical crop centres each corner. The original column comes from the baseline production build. The other columns share the 0.014 production bundle, with the 0.008 and 0.020 previews substituting only the housing radius in the browser’s local script response.

At normal camera scale and native DPR 1 the four housings read as smooth, so each retains two rounding segments. Both close-ups in the selected column matched the final production build pixel for pixel.

## Frame cost

| View and build | Submitted frames | CPU ms · mean / p95 | GPU ms · mean / p95 | Missed 60 Hz slots / observed gaps | Compositor dropped / begun |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop home · before | 360 | 4.41 / 13.90 | 6.78 / 7.85 | 0 / 359 | 0 / 360 |
| Desktop home · after | 331 | 7.91 / 21.00 | 8.19 / 11.40 | 32 / 330 | 20 / 360 |
| Desktop home · after, repeat | 361 | 3.00 / 8.30 | 7.51 / 9.29 | 0 / 360 | 0 / 361 |
| Phone home · before | 100 | 5.52 / 8.90 | 3.96 / 4.69 | 0 / 360 | 0 / 360 |
| Phone home · after | 100 | 6.86 / 10.90 | 4.36 / 5.61 | 0 / 359 | 1 / 361 |
| Phone home · after, repeat | 98 | 5.77 / 8.70 | 6.01 / 8.31 | 0 / 359 | 2 / 361 |
| Phone looking right · before | 361 | 2.60 / 7.20 | 3.64 / 4.30 | 0 / 360 | 0 / 360 |
| Phone looking right · after | 361 | 2.79 / 6.90 | 3.56 / 4.33 | 0 / 360 | 0 / 361 |
| Phone looking right · after, repeat | 361 | 3.20 / 8.40 | 4.41 / 6.39 | 0 / 360 | 1 / 361 |

The frame verifier measured six seconds at each resting view, with motion enabled, on native Windows Chrome 158 and Intel UHD graphics (ANGLE D3D11). It timed the CPU callback on submitted frames and used WebGL2 elapsed-time queries for GPU time. An independent animation callback observed 60 Hz intervals. The compositor counts come from a separate six-second trace. The desktop was 1440 × 900 at DPR 1. Chrome emulated the 390 × 844 phone at DPR 2. [Measurement script](../../../scripts/verify-studio-screens.mjs)

All nine samples recorded **zero full-room redraws**. The median draws per submitted frame before and after were 45 at desktop home, 20 at phone home and 35 on the phone looking right. At initialisation, the room and its shadows also matched exactly at both capture sizes and DPR 2. Desktop used 129 calls and 94,032 triangles. Phone used 109 calls and 78,484 triangles.

The first final desktop sample missed 32 refresh slots, prompting a second run of the same production build. That run missed zero desktop slots and dropped zero desktop compositor frames. Both final desktop GPU means were higher than the original 6.78 ms. The spread between runs limits attribution to this change. Physical handset timings remain open.

## Checks

The baseline was measured on `5a507b7` before editing the source. The final application and tests are at `b4a0b43`. Both ran on Node 24.21.0 and built with the normal Google Fonts loader. The baseline build ID was `yCQYO6Nk-3xSt_CGp5aVA` and the final build ID was `mtHCGB-up3dwQdnnEoWgL`.

| Command | Before · exit and result | After · exit and result |
| --- | --- | --- |
| Studio CI command below | 0 · 282 passed, 0 failed | 0 · 283 passed, 0 failed |
| `npm run test:assistant` | 0 · 300 passed, 0 failed | 0 · 300 passed, 0 failed |
| `npm run eval:assistant` | 0 · 17/17 fixtures, recall@4 1 | 0 · 17/17 fixtures, recall@4 1 |
| `npm run typecheck` | 0 · 0 diagnostics | 0 · 0 diagnostics |
| `npm run lint` | 0 · 0 errors or warnings | 0 · 0 errors or warnings |
| `npm run build -- --no-lint` | 0 · 15/15 pages generated | 0 · 15/15 pages generated |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 · 30 files, 1,777,057 raw / 525,536 gzip / 445,891 Brotli bytes | 0 · 30 files, 1,777,846 raw / 525,828 gzip / 446,050 Brotli bytes |
| `node components/studio/scene/verify-controller.mjs` | 0 · 112 passed, 0 failed | 0 · 113 passed, 0 failed |
| `node scripts/verify-studio-read.mjs private <evidence-dir>` | 0 · 64 passed, 0 failed | 0 · 64 passed, 0 failed |
| `node scripts/verify-studio-screens.mjs <evidence-dir> --baseline` | 0 · 3/3 frame and cache checks | 0 · 3/3 frame and cache checks |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The browser commands used `ORCA_BIN=./scripts/studio-browser-chrome.mjs`, private Chrome profiles and debugger port 9370. `STUDIO_BASE` was `http://127.0.0.1:4358` before and `http://127.0.0.1:4359` after. The first screenshot helper exited 1 while Chrome was starting. Waiting for DevTools on the assigned port produced the baseline captures on the original build. Across all routes, the static JavaScript totals rose by 789 raw, 292 gzip and 159 Brotli bytes.

## Assertions and commits

The lane added one geometry regression and kept every existing assertion. Against the original housing and resource sources, that regression failed at the centre monitor’s side depth edge. It also verifies that all four housings still share a draw with the hinges.

| Local commit | Change |
| --- | --- |
| `c5a9f52` | Housing geometry and static batching |
| `b4a0b43` | Ray tests through the rendered geometry |
| `6cdeddd` | This report, the comparison and four lossless room captures. Not merged; the coordinator committed this report with re-encoded captures instead. |
