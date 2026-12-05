# Round 3 joined verification

All checks passed on `b7ca401`, the first checkout tested with both `r3-trace2` and `r3-inspect2`. The refreshed record is committed in `5dda5a4`. The desktop still shows **BUILD `5dda5a4`** dated 5 Dec 2026. Its SCRIPT and PASSING rows cite the measured revision `b7ca401` on the same date. [1440 × 900 inspect still](r3-join/1440x900-inspect.webp)

## Verified record

| Field | Previous | Refreshed |
| --- | --- | --- |
| Measured revision | `6b4dabd8ffad0971eeb81b932b8168787bd5c8df` | `b7ca4011b5cfb428f7ba5856f5d9718194a639d8` |
| UTC date | 2026-12-05 | 2026-12-05 |
| All-route JavaScript, Brotli bytes | 458,734 | 459,467 |
| Scene tests passed | 282 | 283 |
| Assistant tests passed | 304 | 311 |
| Retrieval fixtures passed | 17 | 17 |

The measured scripts grew by 733 bytes. Both values round to the displayed 459 KB.

## Checks on clean b7ca401

The runs used Node 24.21.0 on Windows. In the commands below, `$run` stands for `%TEMP%\portfolio-r3-join-600e8b36baba`, which holds the full command logs, exit codes and browser measurements. `$inspectPort` is the `file:///` URL of `inspect-port.mjs` in that directory.

| Command | Exit | Result |
| --- | ---: | --- |
| CI studio command shown below | 0 | 283 passed, 0 failed |
| `npm run test:assistant` | 0 | 311 passed, 0 failed |
| `npm run eval:assistant` | 0 | 17 of 17 fixtures passed, supported-topic recall@4 of 1.00 |
| `npm run typecheck` | 0 | 0 TypeScript errors |
| `npm run lint` | 0 | 0 ESLint warnings or errors |
| `npm run build -- --no-lint` | 0 | 15 of 15 static pages, build `CpNzERevjCDR68ciQ_zh7` |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 32 files, 1,814,670 raw bytes, 540,939 gzip bytes, 459,467 Brotli bytes |
| `node components/studio/scene/verify-controller.mjs` | 0 | 113 passed, 0 failed |
| `node scripts/verify-studio-read.mjs private "$run/read"` | 0 | 64 passed, 0 failed |
| `node --import $inspectPort scripts/verify-studio-inspect.mjs "$run/inspect-before"` | 0 | 314 passed, 0 failed, including 23 layout runs, two height sweeps and frame checks |
| `npm run build -- --no-lint` with written answers enabled for the loopback fixture | 0 | 15 of 15 static pages, build `bBEgW-ytfBDCSwxRPm-Rc` |
| `node scripts/verify-answer-trace.mjs "$run/trace"` | 0 | 142 passed, 0 failed |

The scene suite used the exact command from the CI workflow.

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

Read and inspect used `STUDIO_BASE=http://127.0.0.1:4366` with private Chrome 158.0.8127.108. Read used its debugging pipe via `ORCA_BIN=./scripts/studio-browser-chrome.mjs`. Inspect hard-codes port 9372. The temporary preload redirected its Chrome launch argument and its DevTools discovery URL to 9374. All verifier files and assertions matched the joined revision.

Trace used `STUDIO_TRACE_PORT=4366` and `STUDIO_TRACE_DEBUG_PORT=9374`. Its production build used the verifier’s fixture configuration. All written answers came from the loopback stub on 4367 using its inert placeholder credential. Every build used the normal Google Fonts loader.

## Refresh and confirmation

The worktree was clean at `b7ca401` after the browser runs. The refresh script repeated the scene and assistant suites, retrieval evaluation, production build and script measurement before writing the record. The subsequent production build picked up the record commit for the BUILD row.

| Command | Revision | Exit | Result |
| --- | --- | ---: | --- |
| `node scripts/refresh-studio-inspect-record.mjs` | `b7ca401` | 0 | Wrote the values above after measuring build `YmeM_H3EEtD8CrNrJqtNa` |
| `npm run test:assistant` | `5dda5a4` | 0 | 311 passed, 0 failed |
| `npm run build -- --no-lint` | `5dda5a4` | 0 | 15 of 15 static pages, build `LHrwIM3RLM3crKvRjK3Ik` |
| `node --import $inspectPort scripts/verify-studio-inspect.mjs "$run/inspect-after"` | `5dda5a4` | 0 | 314 passed, 0 failed |

The 1440 × 900 capture from the confirmation run shows **459 KB BROTLI, ALL ROUTES** and **283 SCENE, 311 ASSISTANT, 17 RETRIEVAL**. The verifier encoded the still at WebP quality 85. The saved file is 181,776 bytes and contains a lossy VP8 image.

## Inspect frame cost

The verifier took one six-second sample at rest per viewport and revision on Intel UHD Graphics using ANGLE/D3D11. Each timing is the mean / p95 for submitted frames, in milliseconds.

| Viewport and revision | Frames | CPU ms | GPU ms | Room redraws | Line redraws |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1440 × 900 · `b7ca401` | 361 | 2.57 / 4.20 | 6.28 / 7.14 | 0 | 0 |
| 1440 × 900 · `5dda5a4` | 362 | 3.78 / 8.30 | 7.60 / 8.29 | 0 | 0 |
| 390 × 844 · `b7ca401` | 0 | — | — | 0 | 0 |
| 390 × 844 · `5dda5a4` | 0 | — | — | 0 | 0 |

The phone timing used a 390 × 844 emulated viewport at device pixel ratio 2 in desktop Chrome. The private browsers and servers exited, and all three assigned ports were available after confirmation. The record commit contains only the generated TypeScript file. The evidence commit adds this report and the single still.
