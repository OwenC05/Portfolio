# Inspect mode and the way into it

## Design review

The four production stills use reduced motion so the robot, camera and screen loops hold the same pose across each pair. Inspect generated its line drawing once in each viewport. The browser reported the post-processing path and retained focus on the pressed switch. The desktop still includes the live robot. At the phone’s resting view the robot is outside the frame.

| Viewport | Colour room and way in | Inspect drawing before annotations |
| --- | --- | --- |
| 1440 × 900 | [Colour](r3-inspect/gate/1440x900-colour.webp) | [Inspect](r3-inspect/gate/1440x900-inspect.webp) |
| 390 × 844 | [Colour](r3-inspect/gate/390x844-colour.webp) | [Inspect](r3-inspect/gate/390x844-inspect.webp) |

Inspect holds the layout’s resting camera while the visitor reads. Leaving restores the previous look direction. The switch uses the same bottom-bar grid cell in both views.

## Baseline on 5 December 2026

The worktree was clean at `5a507b7`. Node 24.21.0 built all 15 pages with the normal Google Fonts loader. The original production build ID was `vaSjPJg-lerAtz-zDxd2_`.

| Command | Exit | Result |
| --- | ---: | --- |
| CI studio command below | 0 | 282 passed, 0 failed |
| `npm run test:assistant` | 0 | 300 passed, 0 failed |
| `npm run eval:assistant` | 0 | 17 of 17 retrieval fixtures passed |
| `npm run typecheck` | 0 | Route types generated. No TypeScript errors |
| `npm run lint` | 0 | No warnings or errors |
| `npm run build -- --no-lint` | 0 | 15 of 15 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 30 scripts. 1,777,053 raw, 525,539 gzip and 445,917 Brotli bytes across all routes |
| `node components/studio/scene/verify-controller.mjs` | 0 | 112 passed, 0 failed |
| `node scripts/verify-studio-read.mjs private <evidence-directory>` | 0 | 64 passed, 0 failed |
| `node scripts/verify-studio-screens.mjs <evidence-directory> --baseline` | 0 | Three frame samples passed |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

Each sample spans six seconds in a private Windows Chrome profile. CPU times cover animation callbacks that submitted a room frame. GPU times come from WebGL elapsed-time queries. The phone uses device emulation at DPR 2 with a 1.5 WebGL cap.

| Original colour room | Submitted frames | CPU mean / p95, ms | GPU mean / p95, ms | Room redraws | Compositor drops |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop home, 1440 × 900 | 361 | 3.51 / 9.70 | 6.56 / 7.94 | 0 | 0 |
| Phone home, 390 × 844 | 100 | 5.04 / 8.10 | 5.31 / 6.73 | 0 | 0 |
| Phone after two turns right | 361 | 2.63 / 7.90 | 4.20 / 5.57 | 0 | 0 |

The production server used port 4362 for the baseline and 4363 for the design review. Private Chrome used CDP port 9372. Full command output and frame samples are in `%TEMP%\portfolio-r3-inspect-3ac3d7c6\before`.
