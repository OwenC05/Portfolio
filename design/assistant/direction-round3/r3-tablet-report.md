# Studio bottom bar and upright tablets

Every visible bar control and Ask entry received its own centre click across 22 viewports and five landscape-to-portrait rotations. The final 303 centre clicks produced zero misses. No pair of controls overlapped by more than 1 px on both axes. The lowest contrast across the ten portrait states was **5.37:1**. Header copy cleared the four projected screen faces by at least **17.79 px**, and Study cleared the outside of the raised monitor by **12.55 px**.

## Changes

- At 768–1100 px the bar reserves the full intrinsic width of the arrival message, Inspect or Leave. Landscape projects can wrap within the space left over. The existing compact rules take over on short windows.
- Upright tablets at least 48rem wide use two rows. Projects and its three links share the first. Inspect sits at the left of the second row. The content-width Ask button sits 12 px left of the look controls. When the robot enters view its own invitation takes over. The same button is available during Inspect while the robot is out of shot.
- The portrait header uses its existing night-coloured backdrop across the copy, fading before the top of the highest resting screen. The three fact values each have one line. At heights through 70rem the facts use a zero top margin, zero row gap and a 1.1875rem line height. Taller portraits keep their prior vertical spacing. On the width-only prototype, Study still overlapped the raised face by 33.79 × 2.17 px at 768 × 1024. The coordinator approved tightening these gaps and requested the two-row portrait bar.
- The original components supply the words, button styling, panel and camera. Only the room stylesheet changed in the visitor-facing code. The Inspect verifier now exercises five upright tablets and tracks clearance to Ask throughout the robot beat.

## Controls and screens by size

The baseline recorded 41 overlapping control pairs across these passes. At 1000 × 800, a click on the centre of TypeForge reached Inspect. All five upright sizes originally lost both Ask entries at rest.

Values show baseline → final where they differ. Overlap is the largest horizontal intersection of two visible controls with more than 1 px of overlap on both axes. The click columns count failed trusted centre clicks. Nearest screen is the shortest distance from a visible header text line to one of the four projected face polygons. Where several lines intersect, the table gives the width and height of the widest intersection. ↻ means the same page was rotated after it settled in landscape.

| Viewport | Rest overlap (px) | Inspect overlap (px) | Missed centres, rest / inspect | Ask at rest | Nearest screen, all copy (px) |
| --- | --- | --- | --- | --- | --- |
| 880 × 800 | 44.0 → 0 | 0 | 0 / 0 | robot | 46.43 × 20.00 overlap |
| 920 × 800 | 44.0 → 0 | 0 | 0 / 0 | robot | 27.23 × 20.00 overlap |
| 960 × 800 | 44.0 → 0 | 0 | 0 / 0 | robot | 8.02 × 20.00 overlap |
| 1000 × 800 | 41.1 → 0 | 0 | 1 / 0 → 0 / 0 | robot | 11.16 |
| 1024 × 800 | 29.6 → 0 | 0 | 0 / 0 | robot | 22.68 |
| 1060 × 800 | 12.3 → 0 | 0 | 0 / 0 | robot | 12.82 |
| 1080 × 800 | 2.7 → 0 | 0 | 0 / 0 | robot | 22.41 |
| 1100 × 800 | 0 | 0 | 0 / 0 | robot | 23.26 |
| 1024 × 768 | 29.6 → 0 | 0 | 0 / 0 | robot | 14.33 |
| 960 × 940 | 44.0 → 0 | 0 | 0 / 0 | robot | 49.45 × 20.00 overlap |
| 768 × 1024 | 44.0 → 0 | 0 | 0 / 0 | none → bar | 7.43 → 17.79 |
| 820 × 1180 | 44.0 → 0 | 0 | 0 / 0 | none → bar | 13.60 → 24.81 |
| 834 × 1194 | 44.0 → 0 | 0 | 0 / 0 | none → bar | 18.60 → 27.52 |
| 912 × 1368 | 44.0 → 0 | 0 | 0 / 0 | none → bar | 41.07 → 58.18 |
| 1024 × 1366 | 29.6 → 0 | 0 | 0 / 0 | none → bar | 91.33 → 61.30 |
| 1180 × 820 | 0 | 0 | 0 / 0 | robot | 21.82 |
| 1280 × 800 | 0 | 0 | 0 / 0 | robot | 10.70 |
| 1366 × 1024 | 0 | 0 | 0 / 0 | robot | 0.87 |
| 1440 × 900 | 0 | 0 | 0 / 0 | robot | 20.63 |
| 390 × 844 | 0 | 0 | 0 / 0 | bar | 24.39 |
| 360 × 800 | 0 | 0 | 0 / 0 | bar | 19.88 |
| 844 × 390 | 0 | 0 | 0 / 0 | robot | 81.25 |
| 768 × 1024 ↻ | 44.0 → 0 | 0 | 0 / 0 | none → bar | 131.68 × 14.54 overlap → 45.04 |
| 820 × 1180 ↻ | 44.0 → 0 | 0 | 0 / 0 | none → bar | 92.79 × 4.38 overlap → 55.15 |
| 834 × 1194 ↻ | 44.0 → 0 | 0 | 0 / 0 | none → bar | 81.14 × 1.59 overlap → 57.94 |
| 912 × 1368 ↻ | 44.0 → 0 | 0 | 0 / 0 | none → bar | 32.15 → 91.68 |
| 1024 × 1366 ↻ | 29.6 → 0 | 0 | 0 / 0 | none → bar | 32.83 → 92.36 |

Four landscape views retain existing contact with the raised screen. The two Before lines (“Data scientist there, 2025” and “to 2026, on fraud models”) and the first Study line (“Computer Science and AI”) intersect it at 880 × 800, 920 × 800, 960 × 800 and 960 × 940. Each intersection is 20 px high. The widest is 49.45 px at 960 × 940. Their header geometry is the same on both builds. The approved header changes apply only to upright tablets. [Before at 960 × 940](r3-tablet/before-960x940-rest.webp) · [After at 960 × 940](r3-tablet/after-960x940-rest.webp)

Inspect hides the project links and look controls as before. Measuring their reserved boxes also catches a longer Leave button extending into a neighbour’s place. Negative values in the next table give that intrusion. The narrowest landscape viewports wrap the projects within their column. The portrait two-row positions and individual link line boxes are in the measurements file.

| Landscape viewport | Rest clearance (px) | Inspect clearance (px) |
| --- | --- | --- |
| 880 × 800 | -58.86 → 24.00 | -65.11 → 24.00 |
| 920 × 800 | -58.86 → 24.00 | -65.11 → 24.00 |
| 960 × 800 | -58.86 → 24.00 | -65.11 → 24.00 |
| 1000 × 800 | -41.14 → 24.00 | -47.38 → 24.00 |
| 1024 × 800 | -29.61 → 24.00 | -35.84 → 24.00 |
| 1060 × 800 | -12.33 → 24.00 | -18.56 → 24.00 |
| 1080 × 800 | -2.73 → 24.00 | -8.97 → 24.00 |
| 1100 × 800 | 6.86 → 24.00 | 0.63 → 24.00 |
| 1024 × 768 | -29.61 → 24.00 | -35.84 → 24.00 |
| 960 × 940 | -58.86 → 24.00 | -65.11 → 24.00 |

The 7 unchanged viewport fixtures matched exactly for every header element and bar control, in both modes. At 820 × 1180, turning towards the robot replaced the bar button with its clickable tag. Entering Inspect there used its fixed portrait framing, placed Leave at the left edge and showed bar Ask because the robot had left the shot. Leaving restored the visitor’s view and the robot invitation. Resetting restored the bar button, which opened the ordinary Ask panel with an empty question. [Baseline boxes](r3-tablet/baseline.json) · [Per-control and per-line measurements](r3-tablet/measurements.json)

## Portrait legibility and clearance

Each state used the real settled perspective camera. The verifier projected the same four face corners used by scene/inspect/anchors.ts and measured the actual quadrilaterals as well as their conservative enclosing rectangles. The minimum clearance to an enclosing rectangle was 8.23 px. To measure the outside of the raised monitor, it read the rounded black housing vertices from the material batch and projected their convex silhouette. The final facts and other header copy also cleared every navigation link and room control.

| Viewport | Baseline lowest ratio | Final lowest ratio | Copy to nearest face (px) | Study to raised frame (px) | Projected face pixels dimmed, before → after | Nearest Inspect note to Ask (px) |
| --- | --- | --- | --- | --- | --- | --- |
| 768 × 1024 | 1.09 | 6.01 | 17.79 | 12.55 | 21,312 → 0 / 223,657 | 73.32 |
| 820 × 1180 | 1.00 | 6.00 | 24.81 | 18.81 | 11,825 → 0 / 273,619 | 108.29 |
| 834 × 1194 | 1.00 | 6.00 | 27.52 | 21.45 | 10,775 → 0 / 281,717 | 117.54 |
| 912 × 1368 | 1.00 | 6.00 | 58.18 | 51.27 | 4,680 → 0 / 351,754 | 169.80 |
| 1024 × 1366 | 1.00 | 6.01 | 61.30 | 54.48 | 1,311 → 0 / 397,543 | 245.47 |
| 768 × 1024 ↻ | 3.94 | 5.37 | 45.04 | 39.80 | 29,914 → 0 / 198,674 | — |
| 820 × 1180 ↻ | 3.93 | 5.37 | 55.15 | 49.12 | 24,035 → 0 / 263,773 | — |
| 834 × 1194 ↻ | 3.93 | 5.37 | 57.94 | 51.84 | 22,786 → 0 / 270,209 | — |
| 912 × 1368 ↻ | 3.24 | 5.37 | 91.68 | 84.71 | 13,992 → 0 / 349,884 | — |
| 1024 × 1366 ↻ | 3.20 | 5.37 | 92.36 | 85.42 | 9,197 → 0 / 353,623 | — |

The final header shade dimmed **zero of 2,964,453 sampled face pixels**. This check used a white comparison layer at the scene, a capture with the normal header shade, then one with the left header pseudo-element hidden. Restricting the difference to projected face pixels isolates the shade from screen and robot animation.

### Measured baseline intersections after rotation

| Portrait | Copy | Intersection on the raised face (px) | Stills |
| --- | --- | --- | --- |
| 768 × 1024 | Computer Science and AI | 131.68 × 14.54 | [before](r3-tablet/before-768x1024-rotated-rest.webp) · [after](r3-tablet/after-768x1024-rotated-rest.webp) |
| 768 × 1024 | at Bath, final year | 77.73 × 20.00 | [before](r3-tablet/before-768x1024-rotated-rest.webp) · [after](r3-tablet/after-768x1024-rotated-rest.webp) |
| 820 × 1180 | at Bath, final year | 92.79 × 4.38 | [before](r3-tablet/before-820x1180-rotated-rest.webp) · [after](r3-tablet/after-820x1180-rotated-rest.webp) |
| 834 × 1194 | at Bath, final year | 81.14 × 1.59 | [before](r3-tablet/before-834x1194-rotated-rest.webp) · [after](r3-tablet/after-834x1194-rotated-rest.webp) |

**Open camera item.** At the same portrait size a fresh arrival settled at yaw -13°, pitch -8°. Rotating from settled landscape retained yaw -4°, pitch -6°. This accounts for the different screen positions in the paired captures. Both headings pass the final layout checks. The room retains its existing heading behaviour.

### Contrast against the brightest background pixel

The verifier grouped actual text ranges by rendered line. It hid the header children while retaining the backdrop, decoded the lossless browser screenshot, and selected the highest relative-luminance pixel inside each line box. For translucent foregrounds it composited the computed copy colour over that exact pixel before calculating the WCAG ratio. Ratios are measured before WebP encoding. Each list follows reading order. The dot separates each fact label from its value lines and the arrow separates baseline from final. A dash denotes copy hidden at that viewport. The 4.5:1 target applies to upright tablets in both headings.

| Viewport | Name | Role | Tagline | Now label · value | Before label · value | Study label · value | Work / About / Contact |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 880 × 800 | 5.55 | 4.25 | 7.50 | 6.01 · 10.72, 15.46 | 6.01 · 4.22, 7.20 | 6.01 · 5.52, 16.11 | 14.71 / 15.62 / 16.78 |
| 920 × 800 | 5.55 | 4.25 | 8.16 | 6.01 · 12.12, 16.01 | 6.01 · 4.23, 6.85 | 6.01 · 6.62, 16.47 | 14.51 / 15.80 / 16.80 |
| 960 × 800 | 5.55 | 4.25 | 9.28 | 6.01 · 13.14, 16.24 | 6.01 · 8.71, 8.02 | 6.02 · 7.51, 16.79 | 14.66 / 16.08 / 16.85 |
| 1000 × 800 | 5.55 | 4.25 | 10.77 | 6.01 · 13.94, 16.36 | 6.01 · 14.42, 15.20 | 6.01 · 15.60, 16.90 | 14.52 / 16.35 / 16.93 |
| 1024 × 800 | 5.54 | 4.25 | 10.48 | 6.01 · 14.42, 16.39 | 6.01 · 14.86, 15.60 | 6.01 · 15.88, 16.90 | 14.91 / 16.49 / 16.93 |
| 1060 × 800 | 5.23 | 4.19 | 10.36 | 6.01 · 13.32, 16.79 | 6.01 · 14.67, 16.57 | 6.01 · 15.97, 16.99 | 15.19 / 16.59 / 16.95 |
| 1080 × 800 | 4.99 | 4.19 | 10.16 | 6.01 · 13.81, 16.89 | 6.02 · 14.98, 16.59 | 6.02 · 16.23, 17.01 | 15.36 / 16.76 / 16.97 |
| 1100 × 800 | 4.92 | 4.19 | 10.20 | 6.01 · 14.23, 16.91 | 6.02 · 15.48, 16.62 | 5.85 · 16.47, 17.09 | 15.55 / 16.78 / 16.95 |
| 1024 × 768 | 5.48 | 4.25 | 10.62 | 6.01 · 14.90, 16.50 | 6.01 · 14.55, 16.58 | 6.02 · 15.84, 17.06 | 14.81 / 16.66 / 16.93 |
| 960 × 940 | 5.64 | 4.20 | 10.65 | 5.99 · 14.76, 15.02 | 6.00 · 5.92, 3.55 → 5.92, 3.45 | 6.01 · 4.20, 15.20 → 5.66, 15.20 | 15.09 / 15.76 / 16.65 |
| 768 × 1024 | 16.99 | 9.84 | 1.09 → 11.95 | 6.01 · 13.91, 15.44 → 12.60 | 6.01 · 14.86, 12.77 → 16.24 | 6.02 → 6.01 · 13.14, 16.16 → 13.55 | 16.99 → 16.89 / 16.93 → 16.89 / 16.53 → 16.74 |
| 820 × 1180 | 16.99 | 9.84 | 1.00 → 11.61 | 6.00 → 6.01 · 4.48, 15.02 → 12.43 | 6.00 → 6.01 · 14.22, 14.55 → 16.24 | 6.01 → 6.00 · 12.32, 15.48 → 14.23 | 17.14 → 16.91 / 17.04 → 16.89 / 16.78 → 16.84 |
| 834 × 1194 | 16.99 | 9.84 | 1.00 → 11.61 | 6.00 → 6.01 · 4.48, 15.02 → 12.43 | 6.00 → 6.01 · 14.15, 14.55 → 16.21 | 6.01 → 6.00 · 12.46, 15.50 → 14.56 | 17.25 → 16.89 / 17.02 → 16.89 / 16.71 → 16.79 |
| 912 × 1368 | 16.99 | 9.84 | 1.00 → 11.61 | 6.01 · 4.06, 5.73 → 12.38 | 5.98 → 6.00 · 13.45, 13.78 → 12.72 | 6.00 → 6.01 · 14.10, 15.05 → 16.24 | 17.19 → 17.00 / 17.06 → 16.96 / 16.81 → 16.83 |
| 1024 × 1366 | 16.99 | 9.84 | 1.00 → 11.61 | 6.01 · 4.00, 5.54 → 12.38 | 6.01 · 13.76, 14.10 → 12.46 | 6.01 · 14.31, 15.48 → 16.24 | 15.76 → 16.30 / 16.91 → 16.81 / 16.65 |
| 1180 × 820 | 4.17 | 4.14 | 10.19 | 6.01 · 15.47, 17.09 | 6.01 · 14.86, 17.01 | 5.67 · 16.25, 17.20 | 16.33 / 16.83 / 16.97 |
| 1280 × 800 | 3.49 | 9.59 | 10.80 | 6.01 · 14.76 | 6.01 · 13.30, 14.78 | 5.77 · 14.30 | 16.71 / 16.94 / 16.96 |
| 1366 × 1024 | 2.99 | 9.31 | 5.36, 15.48 | 6.02 · 13.63 | 6.02 · 15.04, 17.14 | 6.02 · 15.86, 17.37 | 16.35 / 16.83 / 16.97 |
| 1440 × 900 | 2.70 | 9.84 | 14.73, 16.00 | 5.74 · 14.21 | 5.65 · 13.64 | 5.57 · 13.10 | 16.83 / 16.97 / 16.96 |
| 390 × 844 | 16.99 | — | — | 6.01 · 15.03 | 5.76 · 14.88 | 5.99 · 16.37 | 16.99 / 16.98 / 16.88 |
| 360 × 800 | 16.99 | — | — | 6.01 · 15.03 | 5.76 · 14.88 | 5.99 · 16.46 | 16.99 / 16.98 / 15.71 |
| 844 × 390 | 16.99 | — | — | — | — | — | 16.76 / 16.72 / 16.62 |
| 768 × 1024 ↻ | 16.99 | 9.84 | 14.52 → 16.65 | 4.01 → 5.38 · 4.37, 14.40 → 12.27 | 5.88 → 5.37 · 13.91, 14.37 → 12.58 | 5.92 → 5.42 · 5.30, 3.94 → 12.10 | 17.04 → 16.89 / 16.74 → 16.88 / 16.82 → 16.81 |
| 820 × 1180 ↻ | 16.99 | 9.84 | 15.85 → 16.79 | 3.93 → 5.38 · 4.06, 5.72 → 12.27 | 5.81 → 5.37 · 13.12, 13.57 → 12.45 | 5.84 → 5.57 · 13.94, 7.19 → 13.11 | 16.90 → 16.88 / 16.92 → 16.89 / 16.97 → 16.89 |
| 834 × 1194 ↻ | 16.99 | 9.84 | 15.46 → 16.76 | 3.93 → 5.38 · 4.12, 5.62 → 12.28 | 5.79 → 5.37 · 13.07, 13.45 → 12.28 | 5.83 → 5.67 · 13.82, 6.97 → 13.58 | 16.87 → 16.88 / 16.98 → 16.89 / 16.97 → 16.89 |
| 912 × 1368 ↻ | 16.99 | 9.84 | 15.28 → 16.77 | 6.01 · 16.91, 5.15 → 16.80 | 3.33 → 5.37 · 3.24, 12.61 → 12.10 | 5.74 → 5.37 · 12.94, 13.73 → 12.56 | 16.87 / 16.82 → 16.85 / 16.93 → 16.91 |
| 1024 × 1366 ↻ | 16.99 | 9.84 | 15.38 → 16.77 | 6.01 · 17.01, 5.22 → 16.89 | 3.32 → 5.37 · 3.20, 12.47 → 12.05 | 5.79 → 5.37 · 12.81, 13.78 → 12.43 | 16.87 → 16.97 / 16.98 → 16.95 / 16.99 |

## Verification

Both runs used production builds, the regular Google Fonts and private Chrome profiles on Windows. No Google Fonts response mock was needed. The site used loopback port 4362 and the answer fixture used 4363. The bar, Inspect and trace probes used port 9372 in turn. Read and screens retained their private Chrome debugging pipes. Answer generation in the trace suite used the local stub. The two recorded Ask-panel openings submitted nothing.

| Command | Baseline exit | Baseline result | Final exit | Final result |
| --- | ---: | --- | ---: | --- |
| CI scene command below | 0 | 283/283 | 0 | 283/283 |
| `npm run test:assistant` | 0 | 317/317 | 0 | 317/317 |
| `npm run eval:assistant` | 0 | 20/20, recall@4 1.00 | 0 | 20/20, recall@4 1.00 |
| `npm run typecheck` | 0 | 0 errors | 0 | 0 errors |
| `npm run lint` | 0 | 0 errors or warnings | 0 | 0 errors or warnings |
| `npm run build -- --no-lint` | 0 | 15/15 static pages | 0 | 15/15 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 33 files, 461,134 Brotli bytes | 0 | 33 files, 461,123 Brotli bytes |
| `node components/studio/scene/verify-controller.mjs` | 0 | 113/113 | 0 | 113/113 |
| `node scripts/verify-studio-read.mjs private <dir>` | 0 | 64/64 | 0 | 64/64 |
| `node scripts/verify-studio-inspect.mjs <dir>` | 0 | 314/314 | 0 | 375/375 |
| `node scripts/verify-studio-screens.mjs <dir>` | 1, then 0 | 36 passed before timeout, 41/41 on retry | 0 | 41/41 |
| `node tests/research-browser.mjs <dir> <approved mock.html>` | 0 | 64/64 | 0 | 64/64 |
| Production build with loopback answers enabled | 0 | 15/15 static pages | 0 | 15/15 static pages |
| `node scripts/verify-answer-trace.mjs <dir>` | 0 | 142/142 | 0 | 142/142 |
| `node scripts/verify-studio-bar.mjs <dir> <reference>` | 0 | Baseline geometry from 22 fresh views plus five rotations | 0 | 341/341 |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

To reproduce the bar checks against a running local production server, supply the recorded boxes as the second argument.

```sh
node scripts/verify-studio-bar.mjs <output-dir> design/assistant/direction-round3/r3-tablet/baseline.json
```

- The first scene attempt ran during worktree dependency installation and exited 1 across nine files because `three` was unavailable. Once Orca’s setup exited and the package resolved, the unchanged pinned checkout passed the full scene suite. The pre-install attempt and the ready baseline have separate receipts.
- The first baseline screens run exited 1 after 36 passes when the phone had navigated back from the raised monitor and the verifier timed out waiting for the footer Writing link. The identical verifier, same build and fresh private profile passed all 41 checks on its authorised retry. The two results are recorded separately as a baseline flake.
- During development the bar verifier checked vertical centres for the 48 px Ask button and 44 px Look controls. All ten portrait states had the required 12 px horizontal gap and shared lower edge. Their centres differed by 2 px. The initial run passed 316 checks and failed those 20 assertions. The corrected check measures the controls’ shared lower edge. The frame check reads the physical housing vertices after the scene batches the static meshes.
- A subsequent test entered Inspect after turning to the robot. It first assumed Inspect would keep the visitor’s heading. The browser found 339 passes and one failure. The controller deliberately uses its fixed home pose while inspecting. The final check verifies the invitation at that pose and verifies that leaving restores the robot invitation.
- All historical assertions remain. The stored Inspect record counts the scene, assistant and retrieval suites, whose totals are still 283, 317 and 20. The baseline JavaScript budget measured 1,819,791 raw bytes and 543,049 gzip bytes. The final still build measured 1,819,791 raw and 543,049 gzip bytes. The first production run of the new layout measured 461,132 Brotli bytes.

### Frame samples

Mean / p95 milliseconds per submitted frame, using the Intel UHD hardware timer and Chrome viewport emulation. These are single runs on the same machine.

| View | Baseline CPU | Baseline GPU | Final CPU | Final GPU |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 colour | 9.00 / 24.70 | 8.31 / 8.82 | 6.69 / 17.20 | 7.47 / 8.31 |
| 1440 × 900 Inspect at rest | 4.53 / 9.30 | 8.04 / 8.40 | 2.95 / 5.90 | 7.40 / 8.18 |
| 390 × 844 colour | 16.88 / 31.90 | 4.89 / 5.32 | 8.75 / 13.90 | 5.46 / 7.57 |
| 390 × 844 Inspect at rest | 0 frames | 0 frames | 0 frames | 0 frames |

## Stills

Lossy VP8 WebP, quality 85. At 820 × 1180 the baseline Ask still was opened by turning towards the robot. The final still was opened from the new bar button.

| View | At rest | Inspect | Ask open |
| --- | --- | --- | --- |
| 1024 × 768 | [before](r3-tablet/before-1024x768-rest.webp) · [after](r3-tablet/after-1024x768-rest.webp) | [before](r3-tablet/before-1024x768-inspect.webp) · [after](r3-tablet/after-1024x768-inspect.webp) | — |
| 960 × 940 | [before](r3-tablet/before-960x940-rest.webp) · [after](r3-tablet/after-960x940-rest.webp) | — | — |
| 768 × 1024 | [before](r3-tablet/before-768x1024-rest.webp) · [after](r3-tablet/after-768x1024-rest.webp) | — | — |
| 820 × 1180 | [before](r3-tablet/before-820x1180-rest.webp) · [after](r3-tablet/after-820x1180-rest.webp) | [before](r3-tablet/before-820x1180-inspect.webp) · [after](r3-tablet/after-820x1180-inspect.webp) | [before](r3-tablet/before-820x1180-ask.webp) · [after](r3-tablet/after-820x1180-ask.webp) |
| 1024 × 1366 | [before](r3-tablet/before-1024x1366-rest.webp) · [after](r3-tablet/after-1024x1366-rest.webp) | — | — |

Final reference views. [1280 × 800](r3-tablet/after-1280x800-rest.webp) · [1440 × 900](r3-tablet/after-1440x900-rest.webp) · [390 × 844](r3-tablet/after-390x844-rest.webp)

Copy-hidden captures, fresh and rotated, accompany the before/after stills for each upright size. [Capture directory](r3-tablet/)

## Local handoff

Runtime CSS is in `01954ff`. The browser verification and baseline boxes are in `9a0d331`, with the frame and bar measurements in `d57a8d2` and the transition from the robot to Inspect in `6e62bab` and `200dd83`. The original baseline is `0d4e816`. The historical browser suites and frame samples used the production build at `9a0d331`. The final bar suite and stills used a fresh production build at `200dd83` with the same room stylesheet. The complete local receipts are under `%TEMP%/portfolio-r3-tablet-0b9abbc6` in `baseline-ready`, `baseline-retry`, `after` and `verified`.
