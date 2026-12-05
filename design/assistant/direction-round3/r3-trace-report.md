# How this answer was made

The Studio and `/ask` offer one disclosure below a written answer’s numbered passages. Both wait for the final event and the end of the stream. Opening it shows the search, the writing time, the quote checks and Ask’s dated test record. Each new question starts with the disclosure closed.

## Where the figures come from

| Figure | Source and calculation |
| --- | --- |
| Published sources | Count the records in `publishedKnowledge` with `publication === 'published'`, the same filter used by retrieval. The current count is seven. |
| Passage count, number, heading and relevance | The retrieval event supplies the hits in rank order. The run assigns rank 1 to the first hit. Cards and trace rows use that rank, padded to two digits. Scores use two decimal places. |
| Search time | The handler measures `retrieve()` with `Date.now()`. The trace uses the retrieval event’s `durationMs`, rounded to whole milliseconds, with “under 1 ms” below one. |
| Writing time | Subtract the retrieval event’s `durationMs` from the done event’s `durationMs`. The latter covers the whole server run. The difference includes the writing request, reply validation and surrounding handler work. The trace converts it to seconds with two decimals and uses “under 0.01 s” below 10 ms. |
| Quotes and filled numbers | Count the citations in the generated answer. Match both `sourceId` and `chunkId` to the ranked hits. The run accepts each quote only when that exact text occurs in its cited passage. Both views mark that substring when the reader opens the passage. |
| Ask’s record | The 1 December run had 25 questions, 20 answers, five declines before a model call and 36 exact quotes. The date and every count in the footnote come from the shared record. The unit test also supplies a record with two failed checks and 39 exact quotes out of 41. |

The writing step always calls the writer “An AI model”. The trace takes no model name as input. The shared record is 414 bytes with LF endings and a final newline. Its SHA-256 is `a7645fd6151522092f563f07eaf40d6835f0610e39a4749691c6efd7e39b3fd3`. [Catalog](../../../lib/knowledge/catalog.ts) · [Run events and timings](../../../lib/assistant/handler.ts) · [Citation validation](../../../lib/assistant/run-state.ts) · [Ask’s record](../../../lib/assistant/ask-record.ts) · [1 December live test](../direction-round2/README.md#the-push-and-the-second-live-test-1-december)

## Layout and captures

On phones the stage continues to place the cards against the resting sheet. It uses the painted card positions and scales to place the open sheet 10 CSS px below the lowest card. The rise and return use the window’s existing easing. Reduced motion applies the destination immediately.

In the reading view the open paper sheet scrolls inside its existing answer panel. Its citation numbers follow retrieval rank, including when the writer cites the passages in a different order. Closing the trace returns the sheet to normal document scrolling.

Chrome captured each full viewport at one image pixel per CSS pixel, directly into lossy WebP at quality 85.

| CSS viewport | Studio closed | Studio open | Reading view open |
| --- | --- | --- | --- |
| 1440 × 900 | [Closed](r3-trace/studio-1440x900-closed.webp) | [Open](r3-trace/studio-1440x900-open.webp) | [Open](r3-trace/ask-1440x900-open.webp) |
| 1280 × 720 | [Closed](r3-trace/studio-1280x720-closed.webp) | [Open](r3-trace/studio-1280x720-open.webp) | — |
| 1024 × 768 | [Closed](r3-trace/studio-1024x768-closed.webp) | [Open](r3-trace/studio-1024x768-open.webp) | — |
| 390 × 844 | [Closed](r3-trace/studio-390x844-closed.webp) | [Open](r3-trace/studio-390x844-open.webp) | [Open](r3-trace/ask-390x844-open.webp) |
| 360 × 800 | [Closed](r3-trace/studio-360x800-closed.webp) | [Open](r3-trace/studio-360x800-open.webp) | — |

### Phone rise

The following positions are CSS pixels from the top of the viewport. Each open measurement reads the cards and the panel together while the room is live.

| Viewport | Resting panel top | Open cards’ bottom | Open panel top | Gap |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 370.00 | 233.20 | 243.19 | 9.99 |
| 360 × 800 | 350.00 | 225.99 | 235.98 | 10.00 |
| 390 × 844, reduced motion | 370.00 | 242.47 | 252.47 | 10.00 |

Both phone sheets returned to within one pixel of their resting top. The verifier sampled card-title clearance throughout the rise and checked it again with a cited passage expanded. Across all seven requested views, the open link sat 11.52 to 12.28 CSS px below the top of the answer area. The footnote remained reachable by scrolling on both phones.

## Verification

The baseline was `5a507b7`. Node 24.21.0 ran each command in this worktree. The full Studio command from CI was

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The production build and local server enabled written answers with the allowed test setting, an inert fixture credential and `ASSISTANT_CLAUDE_BASE_URL=http://127.0.0.1:4361`. The site ran on port 4360. The verifier starts its own loopback answer fixture, Next server and private headless Chrome profile on debugging port 9371, and shuts them down on exit. Chrome used the local long-answer fixture for the captures. This run used no model service or real credential.

| Command | Before | After |
| --- | --- | --- |
| CI Studio command above | 282 passed, 0 failed, exit 0 | 282 passed, 0 failed, exit 0 |
| `npm run test:assistant` | 300 passed, 0 failed, exit 0 | 304 passed, 0 failed, exit 0 |
| `npm run eval:assistant` | 17 fixtures passed, 0 failed, exit 0 | 17 fixtures passed, 0 failed, exit 0 |
| `npm run typecheck` | 0 diagnostics, exit 0 | 0 diagnostics, exit 0 |
| `npm run lint` | 0 ESLint warnings or errors, exit 0 | 0 ESLint warnings or errors, exit 0 |
| `npm run build -- --no-lint` | 15 of 15 pages generated, exit 0 | 15 of 15 pages generated, exit 0 |
| `node .github/scripts/measure-studio-js-budget.mjs` | 30 scripts, 1,777,063 raw / 525,539 gzip / 445,896 Brotli bytes, exit 0 | 30 scripts, 1,782,973 raw / 527,620 gzip / 447,929 Brotli bytes, exit 0 |
| Browser check | Before edits, the temporary baseline probe took two frame samples, exit 0 | `node scripts/verify-answer-trace.mjs design/assistant/direction-round3/r3-trace` passed 120 checks with 0 failures, exit 0 |

The all-route script total grew by 2,033 Brotli bytes. Both builds used the normal Google Fonts loader. The baseline build ID was `Z_C0XcMY_23Txr0lIGphq` and the final ID was `CRyiCFh3k4XM1e81rFghL`.

The browser check compares the visible text, scores, rank order and cited states with the events from the same request. It reads the passage names from Chrome’s accessibility tree and opens a citation to check the highlighted text. After the captures it replays the local reply in controlled chunks to exercise an answer waiting for its done event, a done event waiting for the end of the stream, a missing done event, a failed run, both fallback modes and a second written answer with one citation. The four new unit tests also cover the disabled switch, timing boundaries, records with failed checks and hits with the same chunk ID from different sources. All existing assertions still run. [Unit tests](../../../tests/assistant/answer-trace.test.cjs) · [Browser check](../../../scripts/verify-answer-trace.mjs)

The first desktop reading-view check found the link 412.86 px from the viewport top after the document ran out of scroll room. Scrolling inside the paper sheet fixed that limit. A second measurement caught the button’s top margin reducing its available scroll by two pixels. The final implementation includes that inset when sizing the space below the disclosure.

All twelve WebP files decoded at their requested dimensions and contained lossy VP8 image data. Together they occupy 907,794 bytes. Ports 4360, 4361 and 9371 were free after verification. The command logs and raw frame measurements are in `%TEMP%\portfolio-r3-trace-ac9c3fd2a8e7` on the test machine.

## Frame cost

Chrome 158.0.8127.108 ran the same local written answer at 1440 × 900 and 390 × 844 before and after the change. Each sample spans four seconds of ordinary motion. Mean main-thread cost divides the change in Chrome’s `Performance.getMetrics` task duration by the number of animation-frame intervals. The last column gives the median and 95th percentile of those intervals. Screenshots were taken outside the sample windows.

| Viewport | Build and state | Intervals | Main-thread ms per frame | Frame interval median / p95 in ms |
| --- | --- | ---: | ---: | ---: |
| 1440 × 900 | Before, written answer | 165 | 14.90 | 16.8 / 33.5 |
| 1440 × 900 | After, trace closed | 165 | 14.11 | 16.8 / 33.5 |
| 1440 × 900 | After, trace open | 170 | 16.90 | 16.8 / 33.5 |
| 390 × 844 | Before, written answer | 188 | 8.77 | 16.7 / 33.4 |
| 390 × 844 | After, trace closed | 238 | 7.30 | 16.7 / 16.9 |
| 390 × 844 | After, trace open | 164 | 13.82 | 16.8 / 33.5 |

In the final build, opening the trace added 2.79 ms of main-thread work per frame on desktop and 6.52 ms at the emulated phone size relative to the closed disclosure. These are single samples on this Windows machine. They include browser layout and painting work. GPU execution time was outside the measurement.

## Local commits

| Commit | Change |
| --- | --- |
| `8a87d55` | Shared trace, dated record and rendering tests |
| `a59745a` | Reading-view disclosure, retrieval-rank numbering and marked quotes |
| `7563e7e` | Studio disclosure and compact sheet placement |
| `57d0ccf` | Scroll alignment and clearance above the reading-view link |
| `310afcd` | Loopback browser verifier |
| `55324c9` | Direct quality 85 WebP captures |

The final documentation commit holds this report and its twelve captures. All changes fall within the trace lane’s ownership. The phone measurements use touch emulation in desktop Chrome. Physical handset performance and a screen-reader listening session remain unmeasured.
