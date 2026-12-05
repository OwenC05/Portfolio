# Round 3 research page and raised screen

The new `/research` page publishes the approved question, plan, progress, practice charts and 23 papers. Sixteen papers open Owen’s notes with native HTML disclosures. The scoring panel and Ask use the same four practice sections. The page shows the three completed log entries oldest first. The raised screen opens with the newest entry, followed by The question, The plan and The practice run. Selecting the screen opens the page. The previous dissertation URL returns a permanent HTTP 308 redirect.

## Source and rendering

- The paper module matches all 47,800 bytes of the handoff. Its SHA-256 is `a325c2baa9d633222c8a3a3c1f117f8f500222b0a570c3a396481525d2471f13`. Tests also pin the UTF-8 bytes of each of the 16 notes. Each note’s rendered headings, paragraphs, list items and emphasis matched the approved HTML.
- Ask now links all seven dissertation chunks to their sections on `/research`. The four existing practice sections, six other published records and all 17 original retrieval fixtures matched their baseline values. The three new fixtures retrieve the question, plan and practice passages. The original Qwen benchmark question still retrieves the scope passage. The catalog version is `2026-12-05.1`.
- The production prerender manifest includes `/research` and omits `/work/dissertation`. All 17 disclosures arrive in the initial HTML. Next emits a route registration and CSS-module mappings. The parser, notes and charts execute on the server. The 23 paper titles and a distinct excerpt from each note were absent from all browser scripts.
- Research is beside Writing in the work, writing-detail, Ask and studio document navigation. Writing’s own index links to Research. The site has no sitemap.

## Verification

All baseline and final commands in the matrix exited 0. The clean baseline was `e9fab27`. The final source revision was `41a4dc2`. Node 24.21.0 ran on native Windows. Both build configurations used the normal Google Fonts loader. No live model was called.

| Command | Exit before / after | Baseline | After |
| --- | --- | ---: | ---: |
| CI scene command from `.github/workflows/ci.yml` | 0 / 0 | 283/283 | 283/283 |
| `npm run test:assistant` | 0 / 0 | 311/311 | 317/317 |
| `npm run eval:assistant` | 0 / 0 | 17/17, recall@4 1.00 | 20/20, recall@4 1.00 |
| `npm run typecheck` | 0 / 0 | 0 errors | 0 errors |
| `npm run lint` | 0 / 0 | 0 warnings or errors | 0 warnings or errors |
| `npm run build -- --no-lint` | 0 / 0 | 15/15 static pages | 15/15 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 / 0 | 459,381 Brotli bytes | 461,148 Brotli bytes |
| `node components/studio/scene/verify-controller.mjs` | 0 / 0 | 113/113 | 113/113 |
| `node scripts/verify-studio-read.mjs private <dir>` | 0 / 0 | 64/64 | 64/64 |
| `node scripts/verify-studio-inspect.mjs <dir>` | 0 / 0 | 314/314 | 314/314 |
| `node scripts/verify-studio-screens.mjs <dir>` | 0 / 0 | 42/42 | 41/41 |
| Production build with loopback written answers enabled | 0 / 0 | 15/15 static pages | 15/15 static pages |
| `node scripts/verify-answer-trace.mjs <dir>` | 0 / 0 | 142/142 | 142/142 |
| `node tests/research-browser.mjs <dir> <mock.html>` | — / 0 | New verifier | 64/64 |

The scene suite used the exact CI command.

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

Chrome used private profiles. The site and answer fixture used loopback ports 4368 and 4369. The baseline inspect runner used a temporary `file:///` preload for the Chrome launch and discovery URL. The updated runner reads `STUDIO_INSPECT_DEBUG_PORT=9375` directly and defaults to 9372. Read and screens used their existing private debugging pipe. Trace used debugging port 9375 and the local answer fixture. After the last run, all three ports accepted a fresh bind and the private browser had exited.

### Script budget

| All-route JavaScript | Baseline | Final source | Change |
| --- | ---: | ---: | ---: |
| Files | 32 | 33 | +1 |
| Raw bytes | 1,814,670 | 1,819,787 | +5,117 |
| Gzip bytes | 540,943 | 543,057 | +2,114 |
| Brotli bytes | 459,381 | 461,148 | +1,767 |

From the clean checkout at `41a4dc2`, `node scripts/refresh-studio-inspect-record.mjs` reran the scene, assistant and retrieval suites, built the site and measured 461,149 Brotli bytes. The refresh measured one byte more than the standalone build of the same source. The two increases over baseline were 1,768 and 1,767 bytes respectively, both 0.38%. Commit `d7dc5a5` contains only the generated record. On that commit the assistant suite passed 317/317, the production build generated 15/15 static pages and inspect passed 314/314. The final still shows BUILD `d7dc5a5` and the recorded 283 / 317 / 20 measured at `41a4dc2`.

### Browser observations

At 1440 × 900, 1024 × 768, 390 × 844 and 320 × 568, the page used the full viewport without horizontal scrolling, including with all notes open. The figure blocks, line orientation, labels, chart patterns and counts matched the mock. Enter and Space each opened and closed a note with visible keyboard focus. The legacy URL landed on the new page at every size.

Chrome observed the real monitor canvases and sampled the four fully drawn cards. All painted glyphs fit each 708 × 290 card layer. The practice labels reach the bottom boundary. A trusted click on the raised monitor opened the research page. Inspect showed “Practice run completed” with its existing scale and evidence rows and the raised face’s source date of 1 Dec 2026.

With Lewis and Dong open, the full desktop page is 1440 × 7911, matching the current `mock.html`. The supplied WebP is 1440 × 7888. Dong’s first self-check takes two lines in the HTML and one in the supplied still.

### Frame samples

Each cell gives mean / p95 milliseconds per submitted frame on the Windows Intel UHD renderer. Phone figures use Chrome viewport emulation.

| View | Baseline CPU | Baseline GPU | After CPU | After GPU |
| --- | ---: | ---: | ---: | ---: |
| Colour room, 1440 × 900 | 5.35 / 13.30 | 7.24 / 7.86 | 3.36 / 9.60 | 7.06 / 8.36 |
| Colour room, 390 × 844 | 8.51 / 15.70 | 4.47 / 6.37 | 5.94 / 10.10 | 6.12 / 8.03 |
| Inspect at rest, 1440 × 900 | 3.06 / 7.00 | 7.00 / 7.56 | 2.22 / 5.00 | 6.60 / 7.32 |
| Inspect at rest, 390 × 844 | 0 frames | 0 frames | 0 frames | 0 frames |

The desktop inspect samples submitted 362 and 365 frames respectively, with zero room and line redraws. These are single runs on this machine.

## Updated assertions

- The screen test now checks the three real log entries, the four titles, approved paragraphs and bullets, the three statistic labels and values, and the 1 Dec 2026 date. Its empty-log date fallback, equal-date ordering, timing and scene construction assertions still run. The route assertion and router-push assertion now expect `/research`. The catalog URL test retains the original mapping for every other record.
- The historical screen verifier now takes its click target from `RESEARCH_DESTINATION`. Its 3 December raised-face image comparison was retired with coordinator approval. The other three face comparisons, the keyboard Writing link, timing, clipping, selection and lifecycle checks still run. The new suite measures each approved research card.
- The first post-change assistant run exited 1 with 312 passes and five failures in `written-eval.test.cjs`. With coordinator approval its simulated totals now require 28 distinct cases, the first 20 fixture IDs, eight additional probes, 23 eligible requests, 27 pacing intervals, 21 generated outcomes in the endpoint scenario and 161 / 69 reported input / output tokens. The test runner still verifies pricing, metering, the five no-source results and per-case evidence. All 36 tests in that file then passed.
- The next full live evaluation on the preview will make 23 model calls instead of 20 because of the three added retrieval fixtures. The public 1 December live-test record continues to report its original 25 questions.
- Two early runs of the new browser verifier exited 1. Its first navigation predicate attempted to serialise a DOM element and its next run omitted the text event for Enter. The corrected verifier checks a boolean and sends native keyboard text events. Comparing the opening stills also caught a 15 px scrollbar deduction and a mobile metadata-line wrap. The final run includes direct geometry comparisons against the approved mock.

## Stills

Each capture is a lossy VP8 WebP encoded at quality 85.

- Desktop opening. [still](r3-research/1440x900-opening.webp)
- Full desktop page with the Lewis and Dong notes open. [still](r3-research/1440x900-two-notes-full.webp)
- Phone opening and reading list. [Opening](r3-research/390x844-opening.webp) · [Papers](r3-research/390x844-papers.webp)
- Raised monitor. [Latest](r3-research/raised-1-latest.webp) · [The question](r3-research/raised-2-the-question.webp) · [The plan](r3-research/raised-3-the-plan.webp) · [The practice run](r3-research/raised-4-the-practice-run.webp)
- Inspect mode and dissertation rows. [still](r3-research/1440x900-inspect.webp)

## Handoff

The source commits in order are `86926d5`, `36e1078`, `31e8802`, `1b86398`, `3232b08`, `41a4dc2`. The generated record is `d7dc5a5`. Command logs, exit receipts and browser measurements are in `%TEMP%\portfolio-r3-research-9533174f`. The requested local checks are complete.
