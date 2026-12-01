# Round 2 Studio finish

## 1. Baseline on `15eb18c`

Measured on `OwenC05/r2-finish` with Node 24.21.0 and written answers off. The checkout was clean when the matrix started.

| Command | Exit | Result |
| --- | ---: | --- |
| `npm run typecheck` | 0 | Route type generation and TypeScript passed. |
| `npm run lint` | 0 | Zero ESLint warnings or errors. Next printed its `next lint` deprecation notice. |
| CI Studio command below | 0 | 280 passed, 0 failed, 0 skipped. |
| `npm run test:assistant` | 1 | 239 passed, 1 failed, 0 skipped. |
| `npm run eval:assistant` | 0 | 17/17 retrieval fixtures passed. |
| `npm run build` | 0 | 15/15 static pages. Build ID `STY3mlARKzg9tDpMMrKzY`. |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 30 files. 1,738,453 bytes raw, 509,923 gzip, 433,322 Brotli. |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The failure came from the written-answer typography test in `tests/assistant/holo-layout.test.cjs` at line 954. It expected the desktop `--holo-answer-size` to be `0.9375rem` and received `1rem`. That test also expects `1.55` for desktop line height. The approved desktop type is 16/25 px (`1rem` and `1.5625` at the default root size). The compact layout retains 15/23.25 px (`0.9375rem` and `1.55`). Both pairs are present in the starting stylesheet. No source or assertion was changed before reporting this failure to the coordinator.

The coordinator approved replacing the two stale desktop token values and adding two assertions for the original values inside the compact media query. The corrected typography case passed 1/1. All switch-off assertions and production styles retained their starting values.

The baseline build used SHA-256-verified local copies of the prior lane’s six Besley and Hanken Grotesk font files and its CSS responses. The Next font loader read these from this lane’s temporary directory with `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`. The build did not need a font download.
