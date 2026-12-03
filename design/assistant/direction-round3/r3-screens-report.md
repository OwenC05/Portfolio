# Four working studio screens

The studio now plays the four approved loops on its original screen planes. The raised monitor opens Writing by mouse or touch. The project monitors still open their sheets. The thinner hover and selection borders read at both requested sizes. [Design and section 2 close-ups](preview/index.html)

## What ships

| Screen | Loop | Reduced-motion frame |
| --- | --- | --- |
| Dissertation and research, raised | Each card holds its place for 7 s, including a 0.6 s transition. Three cards make 21 s with the empty log. | 0 s, Research in progress |
| Dissertation, centre | 11 s per question, then advances the 1–20 counter. Shows the two Qwen paths, paragraph retrieval and four scoring checks. | 7.6 s |
| Application Copilot, left | 10 s through the three stages of the application workflow. | 8.6 s |
| TypeForge, right | 9.5 s for the practice lines, caret, observed intervals and prediction. | 99 s, 4 s into the cycle |

Each face draws at the section 2 dimensions, 768 × 432 landscape and 400 × 640 portrait. The canvas reads the generated Hanken Grotesk and IBM Plex Mono family names from the studio's CSS variables. Font loading gates the first paint. A later successful font load rebuilds affected lettering on the next visible frame.

The typed research log ships empty. With owner entries, Latest comes first and shows the three newest in date order, preserving the supplied order within a day. With none, the raised screen opens on Research in progress and reads **UPDATED 15 NOV 2026** from the published dissertation record. The test suite supplies its own synthetic entries. [Owner log](../../../lib/knowledge/research-log.ts) · [Card builder](../../../components/studio/scene/screens/research.ts)

The raised screen uses the same depth-aware picking, hover colour and touch target rules as the three projects. Its callback calls Next's router with the exported `RESEARCH_DESTINATION`. The project dock already supplies native buttons to keyboard and screen-reader users. The coordinator chose the existing **Writing** link in the contact footer as the keyboard and screen-reader counterpart for research. Chrome activated it with Enter at both viewports. [Destination and prop](../../../lib/studio-contract.ts) · [Router wiring](../../../components/studio/StudioExperience.tsx)

## Rendering and frame cost

Only the four unlit two-triangle display faces join the robot on the live layer. The physical room, bezels, stands and occluding objects retain the cached room colour and depth. The live faces use the compositor's room-dimming factor, so opening a sheet still dims them with the room. Their existing mipmaps and anisotropy preserve the type on oblique screens. Reduced motion puts all four still faces back into the room cache.

One visible-room clock samples at most 30 times a second. Each face compares the values that affect its pixels, skips holds, and marks its texture for upload only after painting. Canvas text, backgrounds and research cards are prepared once. For small changes the player restores and paints the affected rectangle from the cached base. A single rectangular clip preserved the full-paint pixels at all 32 measured device/phase combinations. If neither a screen nor the robot changes, the scheduler skips the WebGL pass. This uses the existing depth buffer and compositor without a full-room pass on a screen update.

| View and build | Submitted frames | CPU ms, mean / p95 | GPU ms, mean / p95 | Missed 60 Hz intervals | Compositor dropped / begun (drawn) | Full room draws |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop home, before | 361 | 1.38 / 2.00 | 4.71 / 5.99 | 0 / 360 | 0 / 360 (360) | 0 |
| Desktop home, after | 360 | 2.86 / 7.50 | 7.90 / 9.72 | 0 / 359 | 0 / 361 (361) | 0 |
| Phone home, before | 0 | — | — | 0 / 361 | 0 / 0 (0) | 0 |
| Phone home, after | 102 | 4.29 / 6.80 | 6.28 / 8.03 | 0 / 359 | 0 / 360 (122) | 0 |
| Phone looking right, before | 361 | 1.01 / 1.40 | 3.96 / 5.79 | 0 / 360 | 0 / 361 (361) | 0 |
| Phone looking right, after | 361 | 2.41 / 5.60 | 5.74 / 7.62 | 0 / 360 | 0 / 361 (361) | 0 |

Each timing sample covers six seconds after the room and fonts settled, with the robot idle and no pointer, camera or assistant input. CPU measures the production animation callback on frames that submitted a draw. GPU uses WebGL2 elapsed-time queries around that callback. The private browser supplies cross-origin-isolation headers to expose the hardware timer for this sample. Normal site headers are used for navigation and interaction checks. Both sizes ran on native Windows Chrome with Intel UHD graphics and ANGLE D3D11. Phone layout and DPR 2 are emulated, with the site's existing 1.5 cap for the WebGL buffer.

The original phone home view submits zero baseline frames because the idle robot is outside the camera. Two presses of Look right bring it into frame for the final pair of rows. Missed refreshes come from an independent 60 Hz animation observer. Compositor drops come from a separate six-second Chrome trace of the page renderer, counting distinct frame sequence IDs on its layer tree. The original CPU/GPU samples predate all edits. The additional baseline compositor trace uses a new build of the same source revision in a temporary directory. It has a different build ID and different chunk hashes. [Original frame samples and baseline trace](r3-screens/before/) · [Final measurements and checks](r3-screens/verification.json)

## Appearance

The housing is 0.06 wider and taller than the face. The border is 0.022 wider and taller, leaving 0.011 on each side. The lower metal strip is removed. The hinge sits 0.095 below the face and the cable starts 0.03 below it. The screen plane geometry, mounts and stands keep their original positions. [Monitor construction](../../../components/studio/scene/build-studio.ts)

Each pair shows the approved HTML close-up on the left and the real canvas texture on the right at native resolution. The figures compare the lossless capture before WebP encoding. Mean difference is the mean absolute RGB-channel difference on a 0–255 scale. The last column counts pixels within 16 levels on all three channels.

| Paired capture | Visible difference at native size | Mean RGB difference | Pixels within 16 |
| --- | --- | ---: | ---: |
| [Raised research screen](r3-screens/compare-studio.webp) | Paragraph wraps on the same word. The statistics and footer dots align. Letter edges and the dark blue gradient show slight differences in rasterisation. | 1.97 | 97.42% |
| [Dissertation](r3-screens/compare-dissertation.webp) | The paths, chips and Qwen boxes align. The small dashed answer borders and rounded corners differ by about a texture pixel at the ends. | 1.82 | 98.71% |
| [Application Copilot](r3-screens/compare-copilot.webp) | The three stage rows, approval pill and citation markers align. The pill outline and small glyph edges show the residual antialiasing. | 1.44 | 99.48% |
| [TypeForge](r3-screens/compare-typeforge.webp) | The caret is on the same letter and the chart peaks meet the same bars. The fine prediction stroke and letter edges differ slightly in coverage. | 1.73 | 98.78% |

The coordinator reviewed the four pairs and approved keeping these rasterisation differences. The same face also produced identical PNG hashes across the two viewports in reduced motion.

The room captures use the normal camera and renderer. On the phone the verifier operates the existing look controls to bring each face into view. Each numbered image below is a full room capture. Times are seconds from each loop's origin.

| Face and times | 1440 × 900 · DPR 1 | 390 × 844 · DPR 2 |
| --- | --- | --- |
| Research · 1, 7.35, 15, 21.7 | [1](r3-screens/desktop-studio-1.webp) · [2](r3-screens/desktop-studio-2.webp) · [3](r3-screens/desktop-studio-3.webp) · [4](r3-screens/desktop-studio-4.webp) | [1](r3-screens/phone-studio-1.webp) · [2](r3-screens/phone-studio-2.webp) · [3](r3-screens/phone-studio-3.webp) · [4](r3-screens/phone-studio-4.webp) |
| Dissertation · 1.3, 3.75, 7.6, 11.5 | [1](r3-screens/desktop-dissertation-1.webp) · [2](r3-screens/desktop-dissertation-2.webp) · [3](r3-screens/desktop-dissertation-3.webp) · [4](r3-screens/desktop-dissertation-4.webp) | [1](r3-screens/phone-dissertation-1.webp) · [2](r3-screens/phone-dissertation-2.webp) · [3](r3-screens/phone-dissertation-3.webp) · [4](r3-screens/phone-dissertation-4.webp) |
| Copilot · 1.8, 4.8, 6.8, 8.6 | [1](r3-screens/desktop-copilot-1.webp) · [2](r3-screens/desktop-copilot-2.webp) · [3](r3-screens/desktop-copilot-3.webp) · [4](r3-screens/desktop-copilot-4.webp) | [1](r3-screens/phone-copilot-1.webp) · [2](r3-screens/phone-copilot-2.webp) · [3](r3-screens/phone-copilot-3.webp) · [4](r3-screens/phone-copilot-4.webp) |
| TypeForge · 0.3, 2.3, 4, 7.9 | [1](r3-screens/desktop-typeforge-1.webp) · [2](r3-screens/desktop-typeforge-2.webp) · [3](r3-screens/desktop-typeforge-3.webp) · [4](r3-screens/desktop-typeforge-4.webp) | [1](r3-screens/phone-typeforge-1.webp) · [2](r3-screens/phone-typeforge-2.webp) · [3](r3-screens/phone-typeforge-3.webp) · [4](r3-screens/phone-typeforge-4.webp) |

The white hover and amber selected outlines remain continuous at both sizes. The oblique edges have visible pixel steps at phone scale. Sampling 24 positions per edge across three lossless frames found all **384 of 384 positions stable**, with a maximum change of zero RGB levels. [Desktop hover](r3-screens/desktop-hover.webp) · [Desktop selection](r3-screens/desktop-selected.webp) · [Phone hover](r3-screens/phone-hover.webp) · [Phone selection](r3-screens/phone-selected.webp)

At each size reduced motion held the four stills for 1.7 s with zero new paints, texture uploads or submitted room frames. Bringing a second real Chrome tab forward stopped all paints and uploads. Returning resumed them. Scrolling the room out of view also stopped the screen clock. At phone home the document ends with 23 CSS pixels of room still visible, so the verifier temporarily extends the test page by 25 px to produce a genuine non-intersection. [Desktop stills](r3-screens/desktop-reduced.webp) · [Phone stills](r3-screens/phone-reduced.webp)

## Checks before and after

The baseline was measured on `09f4306` before a tracked edit. The application and test source for the final build is `09b647e`. Both use Node 24.21.0 and the repository's existing lockfile. All exit statuses in this table are for the named commands.

| Command | Before · exit and result | After · exit and result |
| --- | --- | --- |
| Studio CI command below | 0 · 280 pass, 0 fail | 0 · 282 pass, 0 fail |
| `npm run test:assistant` | 0 · 286 pass, 0 fail | 0 · 293 pass, 0 fail |
| `npm run eval:assistant` | 0 · 17/17 fixtures, recall@4 1 | 0 · 17/17 fixtures, recall@4 1 |
| `npm run typecheck` | 0 · 0 diagnostics | 0 · 0 diagnostics |
| `npm run lint` | 0 · 0 errors, 0 warnings | 0 · 0 errors, 0 warnings |
| `npm run build -- --no-lint` | 0 · 15/15 pages generated | 0 · 15/15 pages generated |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 · 30 files, 1,749,329 raw / 514,061 gzip / 436,890 Brotli bytes | 0 · 30 files, 1,776,550 raw / 525,427 gzip / 445,754 Brotli bytes |
| Private Chrome verifier | 0 · 3 original idle frame samples, plus 3/3 checks on the supplemental compositor replay | 0 · 42/42 checks, 32 room phases, 4 close-up pairs |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
ORCA_BIN=./scripts/studio-browser-chrome.mjs STUDIO_BASE=http://127.0.0.1:4353 node scripts/verify-studio-screens.mjs
```

For the original frame measurement the command was `node <temp>/bench.mjs <temp>/before`, using the same private Chrome transport on port 4352. Its first attempt waited for 180 submitted phone frames and timed out because the baseline was idle. The six-second window then captured both the stationary view and the additional visible-robot sample. The checked-in verifier accepts `--baseline` to repeat this measurement.

The first baseline budget wrapper exited 1 before invoking the script because it split its argument incorrectly. The literal command above then ran on the original build and exited 0. Static JS increased by 27,221 raw, 11,366 gzip and 8,864 Brotli bytes across all routes. The existing budget remains in force.

Chrome fetched the Latin IBM Plex Mono 400 file (10,016 bytes) and 500 file (10,056 bytes), adding **20,072 font bytes** to a cold studio visit. With `subsets: ['latin']`, Next preloads these two. It emits 12 additional WOFF2 files totalling 71,168 bytes, including ten other unicode-range files that Chrome did not request on this page. The font bytes are separate from the JS figures.

## Assertions, commits and handoff

The controller test for excluded opaque pick blockers previously expected three screen faces and three borders. Both assertions now expect the three projects plus the raised monitor. The real-model reachability loop covers all four targets. The corner-hit fixture places the extra target on a second row, so each target remains independently reachable in the phone viewport. The harness records research openings separately from project selections. The existing material, blocker, disposal, project and camera assertions remain in force.

Two controller tests cover room-cache reuse and distinct raised-screen input. Six screen tests pin the words, card order, phase and still timings, log fixtures, destination, exact bezel dimensions, fonts, changed-pixel updates and motion preference. One component test records the router push and verifies camera and sheet state. The coordinator approved the additional changes to `scene/types.ts`, `scene/picking.ts` and `tests/assistant/studio-experience.test.cjs`. [Screen tests](../../../tests/assistant/studio-screens.test.cjs) · [Browser verifier](../../../scripts/verify-studio-screens.mjs)

| Local commit | Change |
| --- | --- |
| `36efffb` | Screen artwork, owner log and font loading |
| `febc8ff` | Live layer, bezels, picking and Writing navigation |
| `33dae03` | Scene, screen and routing regressions |
| `acaab38` | Dirty-rectangle painting |
| `09b647e` | Exact clipped pixels and recovery after a font load fails |
| `aebac5b` | Private browser instrumentation and visual verifier |

The final documentation commit contains this report and the captures. The screenshots show this lane's base header. The sibling header work has its own branch and verification. The timings describe this Windows GPU and the emulated phone viewport. Actual phone GPU performance and a screen-reader listening session remain unmeasured. Future research entries come from the owner.
