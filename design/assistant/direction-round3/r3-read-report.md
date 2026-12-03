# The ten-second read

The room header now gives Owen’s current role, previous role and study in three labelled rows. All six desktop sizes leave at least 12 CSS px between the rows and every screen and visible robot tag. The closest desktop result is **13.43 px at 1024 × 768**.

**All four phone sizes miss the clearance target.** At the approved 390 × 844 composition, the Study row ends at y=136.98 and the raised screen begins at y=129.98. The reference has the same conflict. I kept the approved composition and recorded the failing measurements and screenshots.

## What changed

`RoomHeader` renders a `dl` from the typed `studioProfile.studioFacts` data. At compact sizes the role leads into the facts, the lede is hidden and Before ends after “2025 to 2026”. The compact scrim follows the bottom of the list when text wraps. On shorter desktops the header sits higher. At 1280 and 1024 px wide the lede fits on one line, leaving room for the values to wrap down the left side of the raised screen at their reference type size. The scrim keeps its strength after the first interaction.

Only the assigned room header, hero CSS, hero content, tests, verifier and report evidence changed in Git. The document header still renders the existing name, role and navigation in both fallback states.

## Production Chrome clearance

The verifier enters the live room, waits for the camera, robot, fonts and room controls, then saves a full-viewport WebP at device scale 1. It projects the vertices of each of the four textured screen faces through the rendering camera. Each row uses its full stacked line height and its visible text width. The distance between two rectangles is zero when they touch or overlap. The tag column gives the smallest distance among the three rows. The phone camera places the robot outside the shot and the tag’s measured rectangle is empty.

| Viewport | Nearest row and screen | Gap | Robot tag | Screenshot |
| --- | --- | ---: | ---: | --- |
| 1920 × 1080 | Study / Application Copilot | 81.52 px | 1,111.90 px | [Room](r3-read/1920x1080.webp) |
| 2560 × 1440 | Study / Application Copilot | 198.42 px | 1,640.59 px | [Room](r3-read/2560x1440.webp) |
| 1440 × 900 | Before / raised | 17.94 px | 629.84 px | [Room](r3-read/1440x900.webp) |
| 1366 × 768 | Before / raised | 20.81 px | 664.74 px | [Room](r3-read/1366x768.webp) |
| 1280 × 720 | Study / Application Copilot | 22.64 px | 514.22 px | [Room](r3-read/1280x720.webp) |
| 1024 × 768 | Before / raised | 13.43 px | 515.37 px | [Room](r3-read/1024x768.webp) |
| 390 × 844 | Study / raised | **0 px** | Hidden | [Room](r3-read/390x844.webp) |
| 360 × 800 | Study / raised | **0 px** | Hidden | [Room](r3-read/360x800.webp) |
| 414 × 896 | Study / raised | **1.01 px** | Hidden | [Room](r3-read/414x896.webp) |
| 430 × 932 | Study / raised | **6.55 px** | Hidden | [Room](r3-read/430x932.webp) |

At 360 × 800 the Before row also comes within 7.22 px of the raised screen. Meeting the 12 px requirement with the current horizontal overlap needs another 25.78 px of vertical separation at 360, 19.00 px at 390, 10.99 px at 414 and 5.45 px at 430. Thinner bezels keep the same screen-face corners. Compact clearance is open for the coordinator’s design decision.

## Beside the preview

In Chrome I turned off directions 1 and 2, kept 3 on, and held **Hold to compare** in both device views. I compared the released preview against the final screenshots.

- **1440 × 900.** The live list starts at y=200.41 against y=200 in the preview. The two-line lede, 56 px label column, Hanken Grotesk weights and colours, 21 px lines and 2 px gaps match. The live role stands alone because the owner deferred the preview’s CV pill. The production capture shows Chrome’s right scrollbar. Its raised screen begins at x=450.77 against x=458.27 in the preview, bringing it 7.50 px closer to Before. [Desktop screenshot](r3-read/1440x900.webp)
- **390 × 844.** The live rows start at y=75.98 against y=76. The label column is 54 px, the type is 12.5 and 14 px, and each line is 19 px high. The three rows and the shorter Before match. The band fades out at about y=172 in both, showing the raised screen directly below Study. Its dark upper edge visually blends with the scrim, although the screen rectangle already reaches the row. [Phone screenshot](r3-read/390x844.webp)

## Before and after

The starting branch was `r3-read` at `09f4306`. The first column records the checks run before any source edits, on Node 24.21.0. Exit codes are shown in parentheses.

| Command | Untouched baseline | Final |
| --- | --- | --- |
| CI Studio suite, full command below | 280 passed, 0 failed (0) | 280 passed, 0 failed (0) |
| `npm run test:assistant` | 286 passed, 0 failed (0) | 289 passed, 0 failed (0) |
| `npm run eval:assistant` | 17/17 retrieval fixtures (0) | 17/17 retrieval fixtures (0) |
| `npm run typecheck` | 0 diagnostics (0) | 0 diagnostics (0) |
| `npm run lint` | 0 ESLint warnings or errors (0) | 0 ESLint warnings or errors (0) |
| `npm run build -- --no-lint` | Google Fonts loader error (1), cached-font retry 15/15 pages (0) | 15/15 pages (0) |
| `node .github/scripts/measure-studio-js-budget.mjs` | 30 scripts, 1,749,325 raw / 514,058 gzip / 436,968 Brotli bytes (0) | 30 scripts, 1,749,836 raw / 514,183 gzip / 437,018 Brotli bytes (0) |
| `node scripts/verify-studio-read.mjs private` | Introduced in this lane | **18 passed, 4 failed (1)**. All four failures are the compact clearance checks above. |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The original build failed in `next/font` while parsing the Google response. The successful retry used the round 2 font fixture via `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`. Inspection of the first comparison found a stale Besley class from the failed build. I replayed the baseline application sources and the final sources separately with empty build caches and the same six font files. Both pages then referenced matching Besley and Hanken classes. The clean baseline generated 15/15 pages and measured 436,973 Brotli bytes, both commands exiting 0. Against that clean baseline, the final changes add **511 raw, 125 gzip and 45 Brotli bytes** across all routes. The clean builds used for the browser evidence were `btgLtuyCv2PLBudtka1sT` and `npltGJfEW1X81g_RULblq`.

The production verifier used `ORCA_BIN=./scripts/studio-browser-chrome.mjs` and `STUDIO_BASE=http://127.0.0.1:4350`. It checks the on-screen copy and tag state at all ten sizes and the type and spacing at both reference sizes. All ten screenshot dimensions were verified. Port 4350 was released at the end.

## Frame cost

I timed the main-thread animation callbacks that advanced the canvas render count in a private Chrome profile with ordinary motion. The idle sample began 900 ms after settlement and ran for four seconds, without screenshots during measurement. Each build had one first-draw sample per size. These are CPU callback timings on this PC. GPU completion time was outside the measurement.

| View and metric | Clean baseline | Final |
| --- | ---: | ---: |
| 1440 × 900 first draw | 698.1 ms | 521.4 ms |
| 1440 × 900 settled draws | 240 in 4.004 s | 241 in 4.012 s |
| 1440 × 900 settled CPU, median / 95th percentile | 1.7 / 2.3 ms | 1.6 / 2.5 ms |
| 1440 × 900 median interval between draws | 16.7 ms | 16.7 ms |
| 1440 × 900 draw calls / triangles per settled frame | 37 / 49,869 | 37 / 49,869 |
| 390 × 844 first draw | 249.0 ms | 255.8 ms |
| 390 × 844 settled draws | 0 in 4.016 s, on demand | 0 in 4.013 s, on demand |

## Assertions and commits

The single replaced assertion in `tests/assistant/studio-panel.test.cjs` pinned `studioProfile.studioInvitation` to the old sentence. Its replacement pins the entire ordered facts array, including every label, the full Before text and its compact alternative. The new suite has three passing tests for the rendered description-list structure and copy, the compact alternative, and removal of the room invitation with coverage of both document fallback states.

- `630eee9` implements the room header and replaces the invitation assertion.
- `c4ec649` adds the three tests and the production browser verifier.
- The local `docs(studio): record room header clearance at ten sizes` commit contains this report and all ten screenshots.

The screen lane’s changes were still separate when these measurements were taken.

## Phones, after hiding the role

All ten viewports clear the 12 CSS px target. The closest phone result is **16.61 px at 360 × 800**, between Study and the raised screen. Hiding the room role alongside the lede raises the rows by 30.39 px on all four phones. Each phone uses the same 8 px gap below the name.

### Production Chrome measurements

All distances are in CSS px. The nearest screen column covers all three rows and all four screen faces. The raised screen and visible robot tag each have their own minimum across the rows. The robot is outside the phone camera view at all four sizes.

| Viewport | Nearest row / screen | Nearest screen before | Nearest screen after | Raised screen after | Robot tag after |
| --- | --- | ---: | ---: | ---: | ---: |
| 1920 × 1080 | Study / Application Copilot | 81.52 | 81.52 | 204.00 | 1,111.90 |
| 2560 × 1440 | Study / Application Copilot | 198.42 | 198.42 | 419.30 | 1,640.50 |
| 1440 × 900 | Before / raised | 17.94 | 17.94 | 17.94 | 629.78 |
| 1366 × 768 | Before / raised | 20.81 | 20.81 | 20.81 | 664.82 |
| 1280 × 720 | Study / Application Copilot | 22.64 | 22.64 | 47.07 | 514.16 |
| 1024 × 768 | Before / raised | 13.43 | 13.43 | 13.43 | 515.42 |
| [360 × 800](r3-read/360x800.webp) | Study / raised | 0.00 | **16.61** | 16.61 | Hidden |
| [390 × 844](r3-read/390x844.webp) | Study / raised | 0.00 | **23.39** | 23.39 | Hidden |
| [414 × 896](r3-read/414x896.webp) | Study / raised | 1.01 | **31.40** | 31.40 | Hidden |
| [430 × 932](r3-read/430x932.webp) | Study / raised | 6.55 | **36.94** | 36.94 | Hidden |

### Compared with the 390 × 844 preview

The preview places the role and its CV button between the name and Now. Its rows run from y=76 to 137 and its shade becomes transparent at y=172. In the new capture, Now starts at y=45.59 and Study ends at y=106.59. The raised screen begins at y=129.98, with its heading visible below Study. The shade follows the rows and becomes transparent at y=141.59, 35 px below Study. The CV button is deferred by the owner. [Phone screenshot](r3-read/390x844.webp)

All four phone captures use the preview’s 54 px label column, 12.5 px labels, 14 px values, 19 px lines, 2 px row gaps and shorter Before text. At 360 × 800 the baseline and new screenshots also show the name close to the Work link. Their final horizontal text gap is 1.28 px. [Narrowest phone screenshot](r3-read/360x800.webp)

### Checks on this branch

The baseline was `a1221ec` on `r3-read2`. Both clean production builds used Node 24.21.0 and the normal Google Fonts loader. Their six WOFF2 files matched by SHA-256. The builds ran with `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` unset.

| Command | Before (exit code) | After (exit code) |
| --- | --- | --- |
| [CI Studio command](#before-and-after) with all nine files and `--test-concurrency=1` | 280 passed, 0 failed (0) | 280 passed, 0 failed (0) |
| `npm run test:assistant` | 289 passed, 0 failed (0) | 291 passed, 0 failed (0) |
| `npm run eval:assistant` | 17/17 retrieval fixtures (0) | 17/17 retrieval fixtures (0) |
| `npm run typecheck` | 0 diagnostics (0) | 0 diagnostics (0) |
| `npm run lint` | 0 ESLint warnings or errors (0) | 0 ESLint warnings or errors (0) |
| `npm run build -- --no-lint` | 15/15 pages (0) | 15/15 pages (0) |
| `node .github/scripts/measure-studio-js-budget.mjs` | 30 scripts, 1,749,842 raw / 514,182 gzip / 437,055 Brotli bytes (0) | 30 scripts, 1,749,842 raw / 514,182 gzip / 437,055 Brotli bytes (0) |
| `node scripts/verify-studio-read.mjs private <evidence-directory>` | 18 passed, 4 phone clearance failures (1) | 29 passed, 0 failed (0) |

The verifier used `ORCA_BIN=./scripts/studio-browser-chrome.mjs` and `STUDIO_BASE` on loopback. Port 4354 served baseline build `Gah4XpZjBPXbtNgUoRF3c` and 4355 served final build `uuZr2p05I4eKHEfNuioY4`. Both ports were released. The local command logs, frame samples and per-row measurements are under `%TEMP%\portfolio-r3-read2-fbdf9a807f42`, with captures in `baseline-shots` and `final-shots`.

The six desktop room headers showed both the role and the lede. A separate Chrome check confirmed that the document role had a visible, on-screen text box at 390 × 844 and 1440 × 900 in both fallback states, with scripting disabled and with WebGL unavailable. All four cases passed.

### Frame cost

The same probe timed main-thread animation callbacks that advanced the room’s render count, with one first-draw sample per view and build. The settled sample began 900 ms after arrival and ran without screenshots.

| Viewport and build | First draw | Settled draws / sample | Settled CPU median / 95th percentile | Median interval |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 before | 559.3 ms | 240 / 4.013 s | 1.7 / 2.2 ms | 16.7 ms |
| 1440 × 900 after | 623.2 ms | 241 / 4.013 s | 1.4 / 2.0 ms | 16.7 ms |
| 390 × 844 before | 246.7 ms | 0 / 4.008 s | On demand | — |
| 390 × 844 after | 256.7 ms | 0 / 4.016 s | On demand | — |

Both desktop samples drew 37 calls and 49,869 triangles per settled frame.

### Assertions and commits for the phone change

- The browser verifier previously measured the compact 8 px gap from the role to Now at 390 × 844. It now measures from the name to Now at every phone size. It checks role and lede visibility at all ten sizes and checks the 35 px fade below Study on every phone.
- The document fallback assertion previously checked the text of the first paragraph. It now checks the role paragraph from the document CSS module, its text and its visibility rules in both fallback states. The shared-copy test in `studio-panel.test.cjs` has a more precise title and still checks the room, document and About text.
- The new unit test pins the compact room query as the only place that hides the role and lede. Against the original CSS, the focused suite had four passes and one failure on the role. After the CSS change, all five passed.
- `fa8941b` contains the compact CSS and unit tests. `63e79db` contains the browser checks. The local `docs(studio): record phone clearance after hiding the role` commit contains this section and the four replacement screenshots. The original four captures are available at `5a7227b`. These measurements use the scene on `a1221ec`, before the separate screens lane joins.

## The name and the links on small phones

At **360 × 800**, the horizontal gap from “Owen Cheung” to “Work” grew from **1.28 to 12.13 CSS px**. Chrome measured the two text ranges after the production fonts loaded. At every whole available width from 320 to 430 px, the name stayed on one line and the gap reached 12 px. The minimum was **12.11 px at 358 px**. The smallest link measured **42.03 × 44 px**.

### Measurements and captures

The raised-screen columns give the smallest distance between any visible row and the projected face of the upper monitor. A zero means the rectangles touched or overlapped. All three rows were visible on the starting build. A dash means this layout shows only the name and navigation.

| Viewport | Name to Work before | Name to Work after | Rows after | Raised screen before | Raised screen after |
| --- | ---: | ---: | --- | ---: | ---: |
| 1920 × 1080 | 1,320.19 | 1,320.19 | Now, Before, Study | 204.00 | 204.00 |
| 2560 × 1440 | 1,960.19 | 1,960.19 | Now, Before, Study | 419.30 | 419.30 |
| 1440 × 900 | 855.88 | 855.88 | Now, Before, Study | 17.94 | 17.94 |
| 1366 × 768 | 801.19 | 801.19 | Now, Before, Study | 20.81 | 20.81 |
| 1280 × 720 | 737.53 | 737.53 | Now, Before, Study | 47.07 | 47.07 |
| 1024 × 768 | 546.34 | 546.34 | Now, Before, Study | 13.43 | 13.43 |
| [360 × 800](r3-read/360x800.webp) | 1.28 | **12.13** | Now, Before, Study | 16.61 | 16.74 |
| 390 × 844 | 31.28 | 31.28 | Now, Before, Study | 23.39 | 23.39 |
| 414 × 896 | 55.28 | 55.28 | Now, Before, Study | 31.40 | 31.40 |
| 430 × 932 | 71.28 | 71.28 | Now, Before, Study | 36.94 | 36.94 |
| [320 × 568](r3-read/320x568.webp) | −38.72 | **15.67** | Now | 0.00 | **26.29** |
| [320 × 844](r3-read/320x844.webp) | −38.72 | **15.67** | Now, Study | 23.39 | **28.79** |
| [375 × 667](r3-read/375x667.webp) | 16.28 | 16.28 | Now, Study | 0.00 | **17.13** |
| [667 × 375](r3-read/667x375.webp) | 308.28 | 308.28 | — | 0.00 | — |
| [844 × 390](r3-read/844x390.webp) | 484.41 | 484.41 | — | 0.00 | — |

The six desktop sizes and the three original phones at 390 px and above matched the baseline for name and link geometry, row positions and shade depth. The four screen-face projections matched at all 15 sizes.

### Values and row choices

The compact header measures the width available after the scrollbar. Link side padding falls continuously from `0.5rem` at 371 px to `0.375rem` at 361 px. Padding alone left 11.28 px at 360. The name there uses 23.086 px (about `1.443rem`), then reaches `1.3rem` at 344 px. The name keeps its Besley face, weight and letter spacing.

Below 344 px the links and name share the reduction. At 320 px the name uses `1.2375rem`, each link has `0.3125rem` side padding, and the link type is 13.006 px. The type and padding floors are `0.8125rem` and `0.3125rem`. Links keep weight 600, a 44 px height and a 40 px minimum width. In the phone sweep the name or links changed only at 320–370 px, the 51 whole widths that originally missed 12 px.

At 320 × 844 the original Study text ended at x = 341.20 px. Its two lines now both start at x = 70 px under the value column. Now stays on one line. The room gives up Before first, then Study, as height runs out. At the two short landscape sizes, Now alone would overlap the raised screen, so the shade ends 8 px below the name. A visible facts list keeps the 35 px fade below its last row. Both document fallback headers keep their existing name, role and navigation.

A second sweep used desktop Chrome with a 15 px scrollbar. It met the same gap at every available width from 320 to 430 px. A 335 px window supplies 320 px for the room. At 305 px available, below the agreed floor, the name reached `1.2rem` and still left **4.88 px** before Work.

### Checks on the joined branch

Node 24.21.0 ran the matrix on `df3475c` and on the finished source. Both clean builds used the normal Google Fonts loader, with `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` unset. All 18 generated WOFF2 files matched by SHA-256.

| Command | Before (exit code) | After (exit code) |
| --- | --- | --- |
| [CI Studio command](#before-and-after), nine files with `--test-concurrency=1` | 282 passed, 0 failed (0) | 282 passed, 0 failed (0) |
| `npm run test:assistant` | 298 passed, 0 failed (0) | 300 passed, 0 failed (0) |
| `npm run eval:assistant` | 17/17 retrieval fixtures (0) | 17/17 retrieval fixtures (0) |
| `npm run typecheck` | 0 diagnostics (0) | 0 diagnostics (0) |
| `npm run lint` | 0 ESLint warnings or errors (0) | 0 ESLint warnings or errors (0) |
| `npm run build -- --no-lint` | 15/15 pages (0) | 15/15 pages (0) |
| `node .github/scripts/measure-studio-js-budget.mjs` | 30 scripts, 1,777,063 raw / 525,543 gzip / 445,879 Brotli bytes (0) | 30 scripts, 1,777,063 raw / 525,544 gzip / 445,883 Brotli bytes (0) |
| `node scripts/verify-studio-read.mjs private <evidence-directory>` | Original verifier, 29 passed, 0 failed (0) | Expanded verifier, 64 passed, 0 failed (0) |

The new unit assertions failed against the starting CSS (5 passed, 2 failed, exit 1) and passed on the final CSS (7 passed, exit 0). They pin compact sizing and the order in which rows give way. The original five assertions, including both document fallbacks, still run. The browser checks now count visible rows and measure the shade from the last visible row or the name. At the original ten sizes the verifier still checks all three labels and values, the measured row spacing, the fade and the clearance required by the previous checks.

The first expanded browser run against the baseline recorded nine failures, including the 360 px text gap. A height-only resize also exposed a stale row count in an intermediate build. The final verifier drives that resize in both directions. At 68 additional cases immediately either side of row-height thresholds, Chrome showed the largest permitted set of rows in all 68. The width sweeps and captures used a private desktop Chrome profile with device emulation. The builds were `DsXjp8cKJNNk0ykRq0OSa` on port 4356 and `yQkMJHCT-MmnSLn0mElIp` on 4357. Both ports were released. Command logs and full measurements are under `%TEMP%\portfolio-r3-head-a8efd8b6ebe5`.

### Frame cost and commits

The same probe recorded one first draw and four seconds of settled main-thread draw callbacks on this PC. The sample began 900 ms after settlement. These timings measure CPU work with ordinary motion.

| Viewport and build | First draw | Settled draws / sample | CPU median / 95th percentile | Median interval |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 before | 512.6 ms | 240 / 4.004 s | 1.6 / 9.5 ms | 16.7 ms |
| 1440 × 900 after | 592.5 ms | 240 / 4.006 s | 1.6 / 9.7 ms | 16.7 ms |
| 360 × 800 before | 210.0 ms | 90 / 4.012 s | 5.7 / 7.2 ms | 49.9 ms |
| 360 × 800 after | 186.4 ms | 89 / 4.012 s | 5.4 / 7.5 ms | 49.9 ms |

`9d36af7` contains the compact CSS and its two unit tests. `38fb1ff` contains the browser checks. The local `docs(studio): record small-phone header measurements` commit adds this section, the replacement 360 × 800 capture and the five new captures.
