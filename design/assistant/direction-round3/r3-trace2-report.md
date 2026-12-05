# A stationary phone answer trace

At 390 × 844 the sheet rises from 370.00 to 256.47 CSS px. At 360 × 800 it rises from 350.00 to 243.38 px. Once the rise finishes, both its top and its height hold steady while the source cards and robot continue moving.

## Placement

In the first four-card browser run the panel stayed at 256.50 px, but passage 03 moved to a different row and its edge reached 364.75 px. A second run caught the same switch at 360 × 800, where the edge reached 348.64 px. Reserving 10 px below those excursions would put the open sheet below its closed top of 370 or 350 px, respectively. The coordinator approved holding the cards’ resting slots for the open compact trace on 5 December. This extends the original panel-only change to the positions and widths of those cards.

The stage uses the existing compact layout solver with a stationary robot in its presenting pose. I projected the visor and tray centres of the loaded production rig through the camera from `ASSISTANT_VIEW.phone`, using `solveFraming` and the robot presentation’s `readAnchors`. With the camera centred horizontally, their offsets from the centreline are below 0.00006 host heights. The visor rests at 0.216105 of the host height. Multiplying that height by 0.306857 gives the scale in CSS pixels per world unit. Over the rig’s seven-second turn and bob, the lowest projected tray position was 0.38174187 of the height. The solver uses 0.38175, rounded outwards. Both coordinates are relative to the scene host. The full-cycle unit test loads the same rig and camera so a framing change is checked against these calibrated values.

Each unexpanded card still tracks the live tray displacement through its spring and adds its own 4 px vertical sine wave. The held layout already includes the lowest tray position. For each card, the stage takes the solved box top, adds half the difference between box height and the rounded DOM height, then adds the fractional CSS border-box height. It reserves 4 px for a floating card and zero for an expanded or fallback card. With reduced motion it uses the actual resting tray offset. The open top is the greatest resulting edge plus 10 px. The sheet’s bottom stays at the same inset, which also fixes the height.

The stage caches the destination across frames. Viewport or host geometry, measured card size, answer, selection, trace state or motion preference can invalidate it. Closing releases the slots to the live solver and keeps the open sheet coordinates for the CSS return. Desktop and short windows continue to use their existing layout paths.

Rise and return both use the window’s 450 ms `cubic-bezier(0.2, 0.8, 0.2, 1)`. Reduced motion applies the destination immediately. A card springing down into a lower row can otherwise put its title in the path of the rising sheet. A targeted opening caught a 2.41 px title overlap. On entry, a card with more than half its height to travel upwards starts with an upward velocity of at least the remaining distance multiplied by the spring’s natural frequency. Position stays continuous, and the existing spring supplies the remaining movement. Across eight further openings, the lowest clearance from a number or title to the rising sheet was 20.76 px at 390 × 844 and 20.15 px at 360 × 800.

## Painted clearances

Each row covers at least eight seconds of animation frames after the rise. Chrome measured the panel and each card’s transformed border box together. For the head measurement it projected every vertex of the actual head and visor meshes through the drawn camera. Clearance is the shortest distance between the resulting head rectangle and a painted card rectangle. The smallest number/title clearance during the preceding rise is also shown.

| Viewport and motion | Frames / seconds | Open top / height (px) | Rise (px) | Top / height drift (px) | Card gap min–max (px) | Minimum head clearance (px) | Minimum title clearance during rise (px) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 390 × 844 | 281 / 8.02 | 256.47 / 577.52 | 113.53 | 0.00 / 0.00 | 14.10–26.02 | 2.62 | 23.94 |
| 360 × 800 | 311 / 8.03 | 243.38 / 546.61 | 106.63 | 0.00 / 0.00 | 12.26–25.24 | 2.53 | 23.36 |
| 390 × 844, reduced | 482 / 8.02 | 252.45 / 581.53 | 117.55 | 0.00 / 0.00 | 9.99–9.99 | 5.86 | 20.58 |

Each card held its width to 0.00002 px. The largest range of a card’s top relative to the live tray was 11.39 px, compared with a half-card height of 36 px. This separates the individual float and spring lag from a change of row. The 3.5-second robot bob and 3.8-second card float go through every relative phase in 133 seconds, so a particular eight-second window may see more than 10 px at its closest approach.

Chrome captured the full normal-motion viewport at one image pixel per CSS pixel using lossy WebP, quality 85. Both files decoded with VP8 image data. They total 94,112 bytes. [390 × 844](r3-trace2/studio-390x844-open.webp) · [360 × 800](r3-trace2/studio-360x800-open.webp)

## Frame cost

Chrome 158.0.8127.108 ran the same long loopback answer at both sizes. For each state the verifier took three four-second samples with ordinary motion. Each main-thread measurement divides the delta of Chrome’s `Performance.getMetrics` task duration by the number of animation-frame intervals. Captures and per-frame mesh measurements ran outside these windows. The last column weights the three sample means by interval count. Each sample cell lists **interval count, main-thread ms/frame, median / p95 interval in ms**.

| Viewport | Build | Trace | Sample 1 | Sample 2 | Sample 3 | Mean ms/frame |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 390 × 844 | Before | Closed | 170, 9.39, 16.8 / 33.5 | 157, 10.90, 33.2 / 33.4 | 164, 9.48, 16.8 / 33.4 | 9.90 |
| 390 × 844 | Before | Open | 164, 13.93, 16.8 / 33.5 | 103, 19.95, 33.4 / 66.6 | 121, 16.86, 33.3 / 50.0 | 16.44 |
| 390 × 844 | After | Closed | 202, 7.65, 16.7 / 33.4 | 209, 8.52, 16.7 / 33.4 | 188, 8.73, 16.7 / 33.4 | 8.29 |
| 390 × 844 | After | Open | 185, 10.41, 16.7 / 33.4 | 187, 9.69, 16.7 / 33.4 | 171, 10.05, 16.7 / 33.4 | 10.05 |
| 1440 × 900 | Before | Closed | 220, 10.22, 16.7 / 33.3 | 159, 20.79, 16.9 / 33.5 | 122, 32.79, 33.3 / 50.1 | 19.07 |
| 1440 × 900 | Before | Open | 215, 11.98, 16.7 / 33.3 | 213, 15.18, 16.7 / 33.4 | 200, 13.91, 16.7 / 33.4 | 13.68 |
| 1440 × 900 | After | Closed | 192, 11.76, 16.7 / 33.4 | 164, 16.09, 16.8 / 33.5 | 177, 17.55, 16.7 / 33.4 | 15.02 |
| 1440 × 900 | After | Open | 142, 19.37, 33.3 / 33.5 | 195, 17.41, 16.7 / 33.4 | 153, 17.02, 33.2 / 33.5 | 17.86 |

On the phone the open trace cost 1.76 ms/frame more than the closed trace, down from 6.54 ms/frame. All six final phone samples had the same 16.7 ms median and 33.4 ms p95 frame interval. Holding the slots and panel alone had left a 2.76 ms/frame difference. Applying CSS layout and paint containment to the scrollable answer body reduced the cost in a rotated comparison of the open sheet from 10.30 to 8.89 ms/frame. The production measurements above include that change.

A separate phone run alternated closed and open three times to check for an ordering effect. The weighted means there were 8.69 and 11.32 ms/frame. Over roughly 12 seconds per state, Chrome recorded 5.16 seconds of main-thread work across 594 closed intervals and 4.79 seconds across 423 open intervals. The number of frames delivered also affects the per-frame comparison. Chrome spent 0.075–0.086 ms/frame on layout when closed and 0.092–0.098 ms/frame when open. Per frame, style recalculation rose from 4.18 to 5.66 ms and scripting from 2.39 to 3.36 ms. Across both runs the open sheet still used more main-thread time.

Desktop averaged 15.02 ms/frame closed and 17.86 open after the change. The open samples were +7.61, +1.32 and −0.53 ms/frame against their corresponding closed samples. The ordering also varied on the baseline. The three pairs did not show a consistent desktop increase.

## Checks

The base was `414bd0f`, including both the corner and trace merges. Node 24.21.0 ran the checks in this worktree. Both builds used the normal Google Fonts loader. All answer requests went to the loopback fixture with the inert test credential. The app, fixture and private headless Chrome used ports 4364, 4365 and 9373 respectively.

| Command | Before | After |
| --- | --- | --- |
| CI Studio command below | Exit 0, 283 passed | Exit 0, 283 passed |
| `npm run test:assistant` | Exit 0, 304 passed | Exit 0, 305 passed |
| `npm run eval:assistant` | Exit 0, 17/17 fixtures | Exit 0, 17/17 fixtures |
| `npm run typecheck` | Exit 0, 0 diagnostics | Exit 0, 0 diagnostics |
| `npm run lint` | Exit 0, 0 warnings or errors | Exit 0, 0 warnings or errors |
| `npm run build -- --no-lint` | Exit 0, 15/15 pages | Exit 0, 15/15 pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | Exit 0, 30 files, 1,783,762 raw / 527,912 gzip / 448,173 Brotli bytes | Exit 0, 30 files, 1,784,442 raw / 528,235 gzip / 448,457 Brotli bytes |
| `node components/studio/scene/verify-controller.mjs` | Exit 0, 113 passed | Exit 0, 113 passed |
| `node scripts/verify-answer-trace.mjs` | Exit 0, 120 checks | Exit 0, 142 checks |

The Studio command from CI was

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

For the unedited baseline, a temporary Node loader remapped the verifier’s three hard-coded ports and repeated its existing frame sample three times. Its original 120 browser assertions all ran. On the finished branch, set `STUDIO_TRACE_PORT=4364` and `STUDIO_TRACE_DEBUG_PORT=9373` when running the verifier. The fixture takes the port immediately above the site. The baseline build ID was `gPr75k_aCbTLwSf1lpJkp` and the final build ID was `9M86uN7wGWmBxFukVK5_C`.

The four-card stage test ran the production rig and camera through 133 simulated seconds. Replaying the test with the baseline stage produced **15,818 writes** to `--chat-y` and `--chat-max-h` and exited 1. The final stage made **zero writes** to all three sheet placement properties. Over the full cycle the simulated lowest painted edge ranged from 225.528 to 246.468 px against a fixed top of 256.470 px. That gives a closest approach of 10.002 px. The test also checks the resting gap with reduced motion, held widths, continuous card positions on both toggles and the outgoing sheet coordinates. [Stage](../../../components/studio/assistant/holo/stage.ts) · [Unit test](../../../tests/assistant/answer-trace.test.cjs)

One former browser assertion required a 10 ± 1 px gap from the cards’ instantaneous position. It was replaced with a rise check and the eight-second clearance and stillness checks because a fixed sheet leaves more space when the cards move up. The rise measurement now includes the number as well as the title. The expanded-passage, resize and row checks supplement the existing disclosure, keyboard, reading-view and lifecycle coverage. [Production browser verifier](../../../scripts/verify-answer-trace.mjs)

`228db05` holds the stage change and regression test, `f9dee78` the browser measurements, and `2d0ca32` the scrollport containment. The closing commit adds this report and both captures. Local command logs and raw samples are in `%TEMP%\portfolio-r3-trace2-46dfeb865b3a`. After the last browser run, ports 4364, 4365 and 9373 had no listeners and the private Chrome process had exited. These phone timings are from touch emulation in desktop Chrome. Physical handset performance remains unmeasured.
