# Inspect notes that leave the screens and their objects visible

The four blueprints stay exposed when inspect opens. At 1280 × 720 and 844 × 390, the full Build note fits beside the screens. At 1024 × 768 it folds to one line, the keyboard tag stays, and the coffee tag drops because the Ask and One beat notes occupy the mug’s space. At 320 × 568, Projects sits above Build and both headings fit on one line. An explicit click or Enter opens a folded note and allows that note to cross a screen. [1024 × 768 on entry](r3-inspect2/1024x768-inspect.webp) · [After opening Build](r3-inspect2/1024x768-build-open.webp)

## Notes and tags at each size

The five notes, in reading order, are **How this studio is built** (Build), **Dissertation and research** (Research), **Projects**, **Ask** and **One beat**. The three portrait notes are Build, Research and Projects. The Music, Keyboard and Coffee tags point to the headphones, mechanical keyboard and mug on its coaster. Tags omitted visually remain available by their full names in Chrome’s accessibility tree.

The distances below are the smallest edge-to-edge gaps observed in CSS pixels over a complete robot beat. The notes and tags both count as labels, including folded headings. The object column measures every shown label and bottom-bar control against every shown tagged object. A dash means the layout had no applicable pair. Distances are rounded to two decimal places. [Measured minima, object bounds, pin rings and leader strokes](r3-inspect2/verification.json)

| Viewport | Open notes | Folded | Shown tags | To screen | Between labels | To visor | To switch | To tagged object |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1440 × 900 | All five | — | All three | 10.34 | 9.00 | 27.33 | 124.64 | 0.99 |
| 1280 × 720 | All five | — | Music, Keyboard | 0.99 | 9.00 | 23.16 | 124.45 | 0.99 |
| 1024 × 768 | Research, Projects, Ask, One beat | Build | Keyboard | 27.23 | 9.00 | 24.31 | 27.98 | 1.00 |
| 390 × 844 | Three portrait notes | — | — | 1.00 | 22.63 | — | 6.00 | — |
| 360 × 800 | Three portrait notes | — | — | 0.99 | 5.03 | — | 6.00 | — |
| 320 × 568 | Research | Build, Projects | — | 3.15 | 5.00 | — | 11.13 | — |
| 844 × 390 | All five | — | Music | 1.00 | 5.00 | 16.90 | 5.00 | 7.90 |
| 1920 × 1080 | All five | — | All three | 42.76 | 135.38 | 169.11 | 226.56 | 1.00 |
| 2560 × 1440 | All five | — | All three | 95.68 | 14.81 | 296.05 | 428.93 | 0.99 |
| 1366 × 768 | All five | — | Music, Keyboard | 0.99 | 9.00 | 24.51 | 79.00 | 1.00 |
| 414 × 896 | Three portrait notes | — | — | 0.99 | 43.44 | — | 6.00 | — |
| 430 × 932 | Three portrait notes | — | — | 0.99 | 57.84 | — | 6.00 | — |
| 320 × 844 | Research, Projects | Build | — | 1.00 | 67.31 | — | 6.00 | — |
| 375 × 667 | Research | Build, Projects | — | 1.01 | 5.00 | — | 74.19 | — |
| 667 × 375 | Research, Projects, Ask, One beat | Build | Music | 0.99 | 5.00 | 13.38 | 5.00 | 30.31 |
| 568 × 320 | Research, Ask, One beat | Build, Projects | — | 1.00 | 5.00 | 111.03 | 5.00 | — |
| 320 × 480 | Research | Build, Projects | — | 1.01 | 108.98 | — | 5.80 | — |
| 320 × 500 | Research | Build, Projects | — | 3.63 | 117.83 | — | 14.08 | — |
| 320 × 400 | — | Notes | — | 37.61 | — | — | 210.13 | — |
| 320 × 360 | — | Notes | — | 37.26 | — | — | 170.13 | — |
| 480 × 270 | — | Notes | — | 72.95 | — | 327.05 | 229.81 | — |
| 390 × 844 · reduced motion | Three portrait notes | — | — | 1.00 | 22.63 | — | 6.00 | — |
| 1024 × 768 · direct renderer | Research, Projects, Ask, One beat | Build | Keyboard | 27.23 | 9.00 | 22.60 | 27.98 | 1.00 |

The verifier independently projects the four screen planes, the moving visor and the three original mesh groups through the live camera. It reads labels and controls from the rendered DOM, checks the full radius of each painted pin and the stroke width of each leader segment, and uses a text range to measure folded headings. Each of the 23 runs covers at least 3.5 seconds, including reduced motion and the direct renderer. Each leader joins its own label at the border. Across the sampled layouts the smallest screen clearance was 0.99 px. The smallest gap to a shown desk object was 0.99 px. The smallest gaps between labels, to the visor and to the switch were 5.00, 13.38 and 5.00 px respectively. The closest pin and leader clearances were 26.64 px and 15.82 px.

### When the headings no longer fit

Placement tries the existing reading positions, then other positions clear of the screens, controls, visor and adjacent notes. Each tilted face reserves its full projected bounding rectangle. At 1440 × 900, moving Projects about 10 px lower leaves the music label and its leader beside the headphones. For a given folding state it tries moving the notes to keep as many complete tags as possible. A desktop or landscape note folds only when the full card layout fails. Build folds first and Projects second. Short portraits begin with the two disclosures from the previous design. The compact heading widths follow the actual typeface, and the two headings stack when their natural widths do not fit on a row.

The coordinator approved one **Notes** disclosure when even the individual folded layout cannot fit. For example, at 320 × 400 the Research card needs 69.38 px of height and the clear strip above its screen is only 61.60 px. The closed disclosure clears all four faces. Opening it presents all five notes in their reading order in one keyboard-scrollable panel, without leaders. The verifier scrolls through One beat, checks focus and access to the controls, and leaves inspect with Escape.

| Viewport width | Height range, CSS px | Layout on entry |
| --- | ---: | ---: |
| 320 px | 340–463 | One Notes disclosure |
| 320 px | 464–710 | Build and Projects folded |
| 320 px | 711–865 | Build folded |
| 320 px | 866–932 | All visible notes open |
| 480 px | 250–411 | One Notes disclosure |
| 480 px | 412–479 | Build folded |
| 480 px | 480 | One Notes disclosure |
| 480 px | 481–510 | Build and Projects folded |

The height sweeps resized the same reduced-motion page by one CSS pixel at a time. At 480 × 480 the short-landscape type sizes no longer apply and the Notes disclosure fits the square view. Native scrollbar width, font metrics and the positions of the visible controls enter the live calculation. The ranges describe these Chrome measurements.

## Production stills

Each image is a lossy WebP encoded at quality 85, at the listed CSS viewport dimensions. The last image records the visitor opening Build.

| Viewport | Inspect |
| --- | --- |
| 1440 × 900 | [Desktop with all three tags](r3-inspect2/1440x900-inspect.webp) |
| 1280 × 720 | [All five notes open](r3-inspect2/1280x720-inspect.webp) |
| 1024 × 768 | [Build folded](r3-inspect2/1024x768-inspect.webp) |
| 390 × 844 | [Phone](r3-inspect2/390x844-inspect.webp) |
| 360 × 800 | [Narrow phone](r3-inspect2/360x800-inspect.webp) |
| 320 × 568 | [Two one-line headings](r3-inspect2/320x568-inspect.webp) |
| 844 × 390 | [Landscape phone](r3-inspect2/844x390-inspect.webp) |
| 1024 × 768 | [Build opened by the visitor](r3-inspect2/1024x768-build-open.webp) |

## Frame cost

Both revisions ran in private Windows Chrome 158.0.8127.108 on Intel UHD Graphics through ANGLE/D3D11. Each inspect-at-rest sample lasted six seconds. Desktop used DPR 1. The emulated phone used DPR 2 with the renderer capped at 1.5. CPU times cover callbacks that submitted a scene frame. GPU times use WebGL elapsed-time queries on those frames. The primary build IDs were `LtL6A2RJVU_THciL21qr-` at `741a432` and `cGENB3Rl0HZqQtLuuKYhU` at `783aa80`. [Frame samples](r3-inspect2/verification.json)

| Inspect at rest | Submitted frames | CPU mean / p95, ms | GPU mean / p95, ms | Room redraws | Line draws |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before · 1440 × 900 | 361 | 2.23 / 4.10 | 6.30 / 7.13 | 0 | 0 |
| After · 1440 × 900 | 361 | 1.50 / 2.50 | 5.81 / 6.62 | 0 | 0 |
| Before · 390 × 844 | 0 | — / — | — / — | 0 | 0 |
| After · 390 × 844 | 0 | — / — | — / — | 0 | 0 |

The phone submitted 0 frames at rest. Neither resting viewport redrew the room or the line texture. On desktop, mean CPU time fell by 0.73 ms and mean GPU time fell by 0.49 ms. Each figure comes from one six-second sample per revision.

The tagged objects consist of many meshes that the studio batches into shared instances. With the coordinator’s approval, `components/studio/scene/build-studio.ts` measures the vertices of the three named groups before batching, `components/studio/scene/types.ts` carries the world bounds on the model, and `lib/studio-contract.ts` exposes the projected rectangles. Those are the three files added to the original ownership. A separate colour-room check resized a settled reduced-motion camera by one pixel to force a full redraw at the target dimensions, then counted the room layer, the live layer and the complete submitted frame.

| Colour redraw at the target size | Room calls / triangles | Live calls / triangles | Whole frame calls / triangles |
| --- | ---: | ---: | ---: |
| Before · 1440 × 900 | 86 / 56,844 | 27 / 49,859 | 124 / 106,714 |
| After · 1440 × 900 | 86 / 56,844 | 27 / 49,859 | 124 / 106,714 |
| Before · 390 × 844 | 66 / 41,296 | 2 / 3 | 79 / 41,310 |
| After · 390 × 844 | 66 / 41,296 | 2 / 3 | 79 / 41,310 |

## Checks before and after

Both columns use this worktree. The baseline at `741a432` includes the merged corner, trace and inspect lanes. The after column uses `783aa80`, before this evidence commit. Counts are passes / failures. Both primary production builds used the normal Google Fonts loader.

| Command | Baseline exit and result | After exit and result |
| --- | ---: | ---: |
| CI studio command below | 0 · 283 / 0 | 0 · 283 / 0 |
| `npm run test:assistant` | 0 · 308 / 0 | 0 · 310 / 0 |
| `npm run eval:assistant` | 0 · 17 / 0 · recall@4 1 | 0 · 17 / 0 · recall@4 1 |
| `npm run typecheck` | 0 · 0 TypeScript errors | 0 · 0 TypeScript errors |
| `npm run lint` | 0 · 0 warnings, 0 errors | 0 · 0 warnings, 0 errors |
| `npm run build -- --no-lint` | 0 · 15 / 15 static pages | 0 · 15 / 15 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 · 32 files · 1,808,631 / 538,603 / 457,363 bytes | 0 · 32 files · 1,813,994 / 540,624 / 459,149 bytes |
| `node components/studio/scene/verify-controller.mjs` | 0 · 113 / 0 | 0 · 113 / 0 |
| `node scripts/verify-studio-read.mjs private <directory>` | 0 · 64 / 0 | 0 · 64 / 0 |
| `node scripts/verify-studio-inspect.mjs <directory>` | 0 · 129 / 0 | 0 · 314 / 0 |
| `node scripts/verify-answer-trace.mjs <directory>` | 0 · 120 / 0 | 0 · 120 / 0 |
| Additional local-stub trace build | 0 · 15 / 15 static pages | 0 · 15 / 15 static pages |

The budget gives raw, gzip and Brotli bytes in that order. The all-route Brotli change was +1,786 bytes.

The CI studio command was

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The first baseline trace **launcher** exited 1 before the verifier started. Node reported `ERR_UNSUPPORTED_ESM_URL_SCHEME` and `Received protocol 'c:'` for the Windows preload path. Using its `file:///` URL ran all 120 checks on the same untouched checkout. The coordinator authorised implementation after reviewing both results. For each trace run a separate fixture-enabled production build served the loopback answer stub, with an inert fixture credential. All retrieval and browser work ran locally with no model call or real key. The servers used ports 4362 and 4363. The inspect and trace verifiers used private Chrome on 9372, and the read verifier used a private debugging pipe. All three assigned ports were free after verification.

Two new unit tests exercise the pure placement function. The first uses the measured 1024 × 768 projection with subpixel values rounded for the fixture, checks the Build and Projects states, and checks that a visible coffee tag clears every note. The second requires moving a note to make room for a tag’s leader.

The prior moving-visor assertion now measures all clearances throughout the beat at every size. The prior 320 × 568 disclosure assertion now opens every visible folded heading at every sampled size and checks controls, visor and tag geometry as well. The single-button layout has separate assertions for that heading, its lack of leaders, access to the reading panel and both the closed and open geometry. Normal phone layouts retain the check on the positions of the two front-facing project notes. The previous checks on entry, cached drawing, focus, announcements, reduced motion, Escape, camera restoration and original screen textures still run. A development run caught an open summary extending past its card at 667 × 375. Another caught the resize verifier sampling before the lazy notes mounted. Both cases have passing checks in the final run.

## Commits and handoff

| Commit | Change |
| --- | --- |
| `3c99b86` | Capture and project the tagged mesh bounds |
| `1e1d266` | Place notes around the screens, visor, controls and tagged objects |
| `658511b` | Measure actual painted clearances and add the 1024 × 768 test |
| `2e54cd7` | Provide the one-button reader when individual notes cannot fit |
| `0b11e5f` | Exercise the reader, scroll, focus and transition heights |
| `3297101` | Move a note when its position would obstruct a tag’s leader |
| `7ba2162` | Wait for the notes before sweeping the viewport height |
| `783aa80` | Prefer a nearby tag position with a leader clear of the blueprint |

The final commit on `OwenC05/r3-inspect2` adds this report, the eight captures and the browser measurements. The captured BUILD row names `783aa80`. SCRIPT and PASSING still cite their measured revision, `6b4dabd`. The coordinator owns the merge with the independently updated phone answer panel and the later refresh of that dated record. Phone evidence comes from Chrome’s touch emulation. Accessibility evidence covers keyboard operation and the browser’s accessibility tree. Physical handset timing and a screen-reader listening session were outside this run.
