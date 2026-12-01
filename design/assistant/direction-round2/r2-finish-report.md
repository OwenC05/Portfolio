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

## 2. Open passages and the moving head

The browser sampled the opened card and both projected meshes (`APA_head` and `APA_face`) on a 50 ms timer for at least four seconds after the card settled. Each trace includes at least 81 paired rectangles. The head envelope is their union. The gap is the smallest rectangle-to-envelope distance across all sampled card positions. Coordinates and distances are in viewport CSS pixels. Card bounds in the tables are the union of the card positions, so a moving card can span more than its CSS width.

On the unchanged product, the stronger `--layout` verifier exited 1 with 21/33 checks passing. The nine answer layouts passed. Twelve of the 24 passages breached 16 px, including card 02 during ordinary motion at all three sizes. Its gap at 1440 × 900 was 0.72 px in ordinary motion and 41.10 px with reduced motion.

### Before the placement change

| Viewport | Motion | Card | Card bounds (L, T, R, B) | Head envelope (L, T, R, B) | Minimum gap |
| --- | --- | ---: | --- | --- | ---: |
| 1440 × 900 | Ordinary | 01 | 881.7, 180.7, 1406.2, 610.4 | 822.0, 266.7, 964.8, 413.7 | 0.00 |
| 1440 × 900 | Ordinary | 02 | 965.6, 190.8, 1405.0, 581.6 | 822.1, 266.7, 964.8, 413.7 | 0.72 |
| 1440 × 900 | Ordinary | 03 | 1002.2, 164.7, 1404.2, 620.8 | 822.0, 266.7, 964.8, 413.7 | 37.34 |
| 1440 × 900 | Ordinary | 04 | 1001.4, 199.8, 1404.9, 582.8 | 822.0, 266.7, 964.8, 413.7 | 36.64 |
| 1440 × 900 | Reduced | 01 | 1005.8, 195.2, 1403.8, 608.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 |
| 1440 × 900 | Reduced | 02 | 1005.8, 207.2, 1403.8, 596.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 |
| 1440 × 900 | Reduced | 03 | 1005.8, 183.2, 1403.8, 620.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 |
| 1440 × 900 | Reduced | 04 | 1005.8, 219.2, 1403.8, 584.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 |
| 1280 × 720 | Ordinary | 01 | 792.6, 79.0, 1250.9, 556.1 | 736.7, 213.3, 851.6, 331.2 | 0.00 |
| 1280 × 720 | Ordinary | 02 | 807.0, 79.0, 1247.6, 544.8 | 736.5, 213.3, 851.5, 331.2 | 0.00 |
| 1280 × 720 | Ordinary | 03 | 884.3, 57.6, 1248.1, 578.6 | 736.7, 213.3, 851.5, 331.2 | 32.77 |
| 1280 × 720 | Ordinary | 04 | 885.0, 87.8, 1248.8, 536.2 | 736.8, 213.3, 851.5, 331.2 | 33.53 |
| 1280 × 720 | Reduced | 01 | 888.9, 88.9, 1247.9, 554.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 |
| 1280 × 720 | Reduced | 02 | 888.9, 88.9, 1247.9, 554.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 |
| 1280 × 720 | Reduced | 03 | 888.9, 64.9, 1247.9, 578.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 |
| 1280 × 720 | Reduced | 04 | 888.9, 100.9, 1247.9, 542.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 |
| 1024 × 768 | Ordinary | 01 | 405.0, 150.0, 845.0, 525.9 | 574.7, 227.9, 695.9, 353.0 | 0.00 |
| 1024 × 768 | Ordinary | 02 | 405.0, 152.5, 845.0, 517.5 | 574.5, 227.9, 695.9, 353.0 | 0.00 |
| 1024 × 768 | Ordinary | 03 | 405.0, 136.7, 845.1, 536.7 | 574.7, 227.9, 695.9, 353.0 | 0.00 |
| 1024 × 768 | Ordinary | 04 | 405.0, 145.3, 845.0, 513.6 | 574.8, 227.9, 695.9, 353.0 | 0.00 |
| 1024 × 768 | Reduced | 01 | 405.0, 160.2, 845.0, 525.2 | 574.9, 244.2, 695.8, 352.9 | 0.00 |
| 1024 × 768 | Reduced | 02 | 405.0, 160.2, 845.0, 525.2 | 574.9, 244.2, 695.8, 352.9 | 0.00 |
| 1024 × 768 | Reduced | 03 | 405.0, 148.2, 845.0, 537.2 | 574.9, 244.2, 695.8, 352.9 | 0.00 |
| 1024 × 768 | Reduced | 04 | 405.0, 160.2, 845.0, 525.2 | 574.9, 244.2, 695.8, 352.9 | 0.00 |
| 1024 × 600 | Ordinary | 01 | 655.0, 26.0, 998.9, 574.0 | 587.5, 177.8, 683.1, 276.0 | 0.00 |
| 1024 × 600 | Ordinary | 02 | 713.5, 26.0, 997.8, 563.2 | 587.4, 177.8, 683.1, 276.0 | 30.43 |
| 1024 × 600 | Ordinary | 03 | 715.1, 26.0, 997.9, 574.0 | 587.5, 177.8, 683.1, 276.0 | 32.08 |
| 1024 × 600 | Ordinary | 04 | 715.6, 26.0, 998.2, 539.1 | 587.6, 177.8, 683.1, 276.0 | 32.50 |
| 1024 × 600 | Reduced | 01 | 405.0, 85.3, 845.0, 450.4 | 587.7, 190.6, 683.0, 275.9 | 0.00 |
| 1024 × 600 | Reduced | 02 | 405.0, 85.3, 845.0, 450.4 | 587.7, 190.6, 683.0, 275.9 | 0.00 |
| 1024 × 600 | Reduced | 03 | 405.0, 73.3, 845.0, 462.4 | 587.7, 190.6, 683.0, 275.9 | 0.00 |
| 1024 × 600 | Reduced | 04 | 405.0, 85.3, 845.0, 450.4 | 587.7, 190.6, 683.0, 275.9 | 0.00 |
| 960 × 540 | Ordinary | 01 | 402.0, 52.6, 842.0, 427.0 | 552.5, 160.0, 638.7, 248.4 | 0.00 |
| 960 × 540 | Ordinary | 02 | 402.0, 52.8, 842.1, 418.0 | 552.4, 159.9, 638.7, 248.4 | 0.00 |
| 960 × 540 | Ordinary | 03 | 402.0, 37.6, 842.0, 428.5 | 552.6, 160.0, 638.6, 248.4 | 0.00 |
| 960 × 540 | Ordinary | 04 | 402.0, 50.0, 842.1, 424.0 | 552.6, 160.0, 638.7, 248.4 | 0.00 |
| 960 × 540 | Reduced | 01 | 402.0, 58.6, 842.0, 423.6 | 552.7, 171.5, 638.6, 248.3 | 0.00 |
| 960 × 540 | Reduced | 02 | 402.0, 58.6, 842.0, 423.6 | 552.7, 171.5, 638.6, 248.3 | 0.00 |
| 960 × 540 | Reduced | 03 | 402.0, 46.6, 842.0, 435.6 | 552.7, 171.5, 638.6, 248.3 | 0.00 |
| 960 × 540 | Reduced | 04 | 402.0, 58.6, 842.0, 423.6 | 552.7, 171.5, 638.6, 248.3 | 0.00 |
| 900 × 650 | Ordinary | 01 | 398.0, 89.0, 829.0, 487.9 | 507.0, 192.9, 609.7, 298.9 | 0.00 |
| 900 × 650 | Ordinary | 02 | 398.0, 101.0, 829.0, 466.1 | 506.8, 192.9, 609.7, 298.9 | 0.00 |
| 900 × 650 | Ordinary | 03 | 398.0, 77.0, 829.0, 499.5 | 507.0, 192.9, 609.7, 298.9 | 0.00 |
| 900 × 650 | Ordinary | 04 | 398.0, 97.4, 829.0, 465.4 | 507.1, 192.8, 609.7, 298.9 | 0.00 |
| 900 × 650 | Reduced | 01 | 398.0, 95.5, 829.0, 484.6 | 507.2, 206.7, 609.6, 298.7 | 0.00 |
| 900 × 650 | Reduced | 02 | 398.0, 107.5, 829.0, 472.6 | 507.2, 206.7, 609.6, 298.7 | 0.00 |
| 900 × 650 | Reduced | 03 | 398.0, 83.5, 829.0, 496.6 | 507.2, 206.7, 609.6, 298.7 | 0.00 |
| 900 × 650 | Reduced | 04 | 398.0, 107.5, 829.0, 472.6 | 507.2, 206.7, 609.6, 298.7 | 0.00 |
| 800 × 500 | Ordinary | 01 | 392.0, 20.0, 741.0, 480.0 | 456.6, 148.2, 536.0, 230.0 | 0.00 |
| 800 × 500 | Ordinary | 02 | 392.0, 20.0, 741.0, 480.0 | 456.5, 148.2, 536.0, 230.0 | 0.00 |
| 800 × 500 | Ordinary | 03 | 391.9, 20.0, 741.0, 480.1 | 456.7, 148.2, 536.0, 230.0 | 0.00 |
| 800 × 500 | Ordinary | 04 | 392.0, 20.0, 741.0, 480.0 | 456.7, 148.2, 536.1, 230.0 | 0.00 |
| 800 × 500 | Reduced | 01 | 392.0, 20.0, 741.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 0.00 |
| 800 × 500 | Reduced | 02 | 392.0, 20.0, 741.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 0.00 |
| 800 × 500 | Reduced | 03 | 392.0, 20.0, 741.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 0.00 |
| 800 × 500 | Reduced | 04 | 392.0, 20.0, 741.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 0.00 |
| 641 × 481 | Ordinary | 01 | 16.0, 16.0, 296.4, 465.0 | 359.7, 142.7, 435.7, 221.1 | 63.36 |
| 641 × 481 | Ordinary | 02 | 16.0, 15.8, 296.0, 465.0 | 359.6, 142.7, 435.7, 221.1 | 63.63 |
| 641 × 481 | Ordinary | 03 | 16.0, 16.0, 296.0, 465.0 | 359.7, 142.7, 435.7, 221.1 | 63.72 |
| 641 × 481 | Ordinary | 04 | 16.0, 16.0, 296.0, 465.0 | 359.7, 142.7, 435.7, 221.1 | 63.74 |
| 641 × 481 | Reduced | 01 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 |
| 641 × 481 | Reduced | 02 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 |
| 641 × 481 | Reduced | 03 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 |
| 641 × 481 | Reduced | 04 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 |

### A desktop size where the three placements run out of space

At 900 × 650, the Studio uses its regular desktop layout. A four-card ordinary-motion probe found the head in the same part of the scene for all four. A second, card-02-only probe measured the card’s actual minimum height as well as its swept bounds. Its first rectangle was (398.00, 111.24, 829.00, 476.30), 431 × 365.06 px. Across 81 samples in 4,003.7 ms, the head envelope was (507.01, 192.86, 609.74, 298.89). The panel ended at x = 374.

After reserving the 16 px clearances, the left side has 101.01 px and the right side has 258.26 px. Both are below the 280 px minimum. Below the head, y = 314.89 to 634 leaves 319.11 px for the 365.06 px card, a 45.95 px shortfall. This is a measured design decision for the coordinator. The request is to allow the existing passage scroller to take up that shortfall when all three full-height placements fail.

The coordinator approved a fourth placement with four lines of passage text as its floor. A private browser probe applied the measured cap to each open card on the original build. It kept the card width, title, controls, padding and type. The visible text height is the paragraph’s `clientHeight` less its vertical padding. Line height was 24 px. The two ordinary-motion stills of card 02 at 900 × 650 were captured before applying the cap.

| Viewport | Card | Uncapped placement | Height below head | Visible text at that cap | Lines |
| --- | ---: | --- | ---: | ---: | ---: |
| 900 × 650 | 01 | Overlaps head | 319 px | 138.4 px | 5.77 |
| 900 × 650 | 02 | Overlaps head | 319 px | 133.4 px | 5.56 |
| 900 × 650 | 03 | Overlaps head | 319 px | 142.4 px | 5.93 |
| 900 × 650 | 04 | Overlaps head | 319 px | 133.4 px | 5.56 |
| 800 × 500 | 01 | Overlaps head | 238 px | 31.4 px | 1.31 |
| 800 × 500 | 02 | Overlaps head | 238 px | 31.4 px | 1.31 |
| 800 × 500 | 03 | Overlaps head | 238 px | 28.4 px | 1.18 |
| 800 × 500 | 04 | Overlaps head | 238 px | 31.4 px | 1.31 |

At 800 × 500, the card was 349 px wide. For card 02 the head envelope was (456.49, 148.21, 536.05, 229.95), and the panel ended at x = 368. With the clearances, the two sides offered 56.49 px and 231.95 px. The bottom edge limit was y = 484. All four failed the 96 px reading floor. This was reported before implementing another placement.

The smallest whole-CSS-pixel viewport using the regular desktop layout is 641 × 481. Width 640 enters the compact layout and height 480 enters the short layout at that width. Chrome confirmed both media queries were false at 641 × 481. The stage used its existing fixed layout there. Cards 01, 02, 03 and 04 all kept their current place, with head gaps of 63.36, 63.63, 63.72 and 63.74 px respectively. The existing card and panel overlap in this fixed layout. No new placement is needed to clear the head there.

### Where the stage changes layout

The coordinator chose the existing fixed stage for windows where even a capped orbit card cannot provide four lines. The enabled desktop now chooses one layout for the window before the question arrives. Resizing recomputes the decision. Card rank, answer text, gaze and the robot’s float do not enter it. Compact and short windows retain their existing layouts.

The orbit decision uses the camera’s authored desktop focus and an outward-rounded head envelope scaled by viewport height. It needs a 280 px side slot or sufficient space below the head for the panel controls and four 24 px passage lines at the default root size. The four-line allowance scales with the root font size. The calculation reserves two action rows for passages under 24 rem wide. The independent browser check still projects every vertex of both meshes. With 16 px root type, the first eligible widths at heights 481, 500, 540 and 600 are respectively 927, 931, 939 and 952 px. At 650 px high, the below-head placement makes orbit possible from 843 px wide. The compact aspect-ratio rule also applies.

| Viewport | Stage | Open cards |
| --- | --- | --- |
| 1440 × 900 | Orbit | Existing side placement, solved using this frame’s intended card width |
| 1280 × 720 | Orbit | Existing side placement, solved using this frame’s intended card width |
| 1024 × 768 | Orbit | Opposite side at 280 px |
| 1024 × 600 | Orbit | Beside the head |
| 960 × 540 | Orbit | Narrowed on the same side |
| 900 × 650 | Orbit | Original width below the head, with a height cap |
| 800 × 500 | Fixed | Same fixed layout for all four cards |
| 641 × 481 | Fixed | Original fixed placement for all four cards |

A browser pass before the final horizontal allowance measured a 15.94 px gap on card 04 at 960 × 540. The spring had carried the card a fraction of a pixel past its intended edge. The horizontal envelope now includes one extra pixel on each side. The height cap leaves one further pixel at the bottom edge for rounding.

The existing passage paragraph has a native, thin vertical scrollbar. At 900 × 650 Chrome measured a 10 px scrollbar gutter. Overflowing passages with the switch on now have a keyboard tab stop and the published passage title as their accessible name. Their first highlighted line moves into view on open if necessary, by assigning `scrollTop` directly. An already visible quote holds its reading position. The focused panel test covers a visible quote and a quote below the fold.

The previous browser assertion tested one reduced-motion rectangle 300 ms after expansion with a zero-pixel clearance. Its replacement checks the minimum against the full mesh envelope, records the stage mode throughout the trace and checks the reading floor in fixed and capped layouts. The original answer, citation, focus and phone scrolling assertions remain. The changes use the existing camera framing and card threads. No scene source changed.

### Regression checks

Three private changes exercised the production build one at a time. Each ran the ordinary-motion card 02 assertion with its normal threshold and exited 1. The compiled client was restored byte for byte after the last change.

| Changed in the scratch check | Viewport | What the browser saw |
| --- | --- | --- |
| Restored the old 440 px width and (405, 160.16) card position | 1024 × 768 | The card overlapped the head. Gap 0 px. |
| Removed the card height cap | 900 × 650 | The head gap fell to 0 px and the card extended 7.06 px beyond the viewport. |
| Removed the window-fit predicate from the served client | 800 × 500 | The stage stayed in orbit and showed 1.27 lines in the passage. Both the fixed-mode and four-line requirements failed. |

One production run passed all 83 layout checks after the horizontal spring allowance. Inspecting the 900 × 650 still then showed that flexbox let the card heading shrink under the height cap. The below-head card now gives its heading its full natural height. The browser compares both the heading and the actions with the same card at uncapped height between paints. Chrome measured 108/108 px for the heading, 44/44 px for the actions and 5.02 visible passage lines at the 317 px card cap. Tab reached the paragraph and its accessible name matched the passage title.

The supplemental pre-change measurements came from a clean production build of the archived `15eb18c` source in this lane’s temporary directory. Its static assets, the baseline build, both pre-change and repaired enabled builds, and all later builds used the same six locally copied font files.

### After the placement change

| Viewport | Motion | Card | Card bounds (L, T, R, B) | Head envelope (L, T, R, B) | Minimum gap | Placement |
| --- | --- | ---: | --- | --- | ---: | --- |
| 1440 × 900 | Ordinary | 01 | 994.9, 176.0, 1403.8, 610.4 | 822.0, 266.7, 964.8, 413.7 | 30.10 | Current side |
| 1440 × 900 | Ordinary | 02 | 1000.4, 191.0, 1403.4, 582.3 | 821.8, 266.7, 964.8, 413.7 | 35.58 | Current side |
| 1440 × 900 | Ordinary | 03 | 1000.1, 163.9, 1404.3, 621.1 | 821.9, 266.7, 964.8, 413.7 | 35.22 | Current side |
| 1440 × 900 | Ordinary | 04 | 1001.8, 200.2, 1404.5, 569.7 | 822.0, 266.7, 964.8, 413.7 | 37.06 | Current side |
| 1440 × 900 | Reduced | 01 | 1005.8, 195.2, 1403.8, 608.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 | Current side |
| 1440 × 900 | Reduced | 02 | 1005.8, 207.2, 1403.8, 596.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 | Current side |
| 1440 × 900 | Reduced | 03 | 1005.8, 183.2, 1403.8, 620.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 | Current side |
| 1440 × 900 | Reduced | 04 | 1005.8, 219.2, 1403.8, 584.2 | 822.2, 286.0, 964.7, 413.7 | 41.10 | Current side |
| 1280 × 720 | Ordinary | 01 | 879.1, 79.8, 1248.0, 557.5 | 736.7, 213.3, 851.6, 331.2 | 27.59 | Current side |
| 1280 × 720 | Ordinary | 02 | 883.6, 80.6, 1247.6, 545.7 | 736.5, 213.3, 851.5, 331.2 | 32.05 | Current side |
| 1280 × 720 | Ordinary | 03 | 884.2, 59.0, 1248.2, 577.0 | 736.7, 213.3, 851.5, 331.2 | 32.66 | Current side |
| 1280 × 720 | Ordinary | 04 | 884.9, 87.3, 1248.7, 539.7 | 736.8, 213.2, 851.6, 331.2 | 33.28 | Current side |
| 1280 × 720 | Reduced | 01 | 888.9, 88.9, 1247.9, 554.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 | Current side |
| 1280 × 720 | Reduced | 02 | 888.9, 88.9, 1247.9, 554.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 | Current side |
| 1280 × 720 | Reduced | 03 | 888.9, 64.9, 1247.9, 578.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 | Current side |
| 1280 × 720 | Reduced | 04 | 888.9, 100.9, 1247.9, 542.0 | 736.9, 228.7, 851.4, 331.1 | 37.50 | Current side |
| 1024 × 768 | Ordinary | 01 | 715.0, 48.7, 995.0, 623.3 | 574.7, 227.9, 695.9, 353.0 | 19.08 | Opposite, 280 px |
| 1024 × 768 | Ordinary | 02 | 715.0, 66.7, 995.0, 603.8 | 574.4, 227.9, 695.9, 353.0 | 19.08 | Opposite, 280 px |
| 1024 × 768 | Ordinary | 03 | 714.7, 29.1, 995.0, 645.1 | 574.7, 227.9, 695.9, 353.0 | 18.77 | Opposite, 280 px |
| 1024 × 768 | Ordinary | 04 | 714.7, 72.3, 995.0, 589.9 | 574.8, 227.9, 695.9, 353.0 | 18.79 | Opposite, 280 px |
| 1024 × 768 | Reduced | 01 | 715.0, 63.7, 995.0, 621.5 | 574.9, 244.2, 695.8, 352.9 | 19.22 | Opposite, 280 px |
| 1024 × 768 | Reduced | 02 | 715.0, 74.2, 995.0, 611.2 | 574.9, 244.2, 695.8, 352.9 | 19.22 | Opposite, 280 px |
| 1024 × 768 | Reduced | 03 | 715.0, 39.7, 995.0, 645.5 | 574.9, 244.2, 695.8, 352.9 | 19.22 | Opposite, 280 px |
| 1024 × 768 | Reduced | 04 | 715.0, 86.2, 995.0, 599.2 | 574.9, 244.2, 695.8, 352.9 | 19.22 | Opposite, 280 px |
| 1024 × 600 | Ordinary | 01 | 710.3, 26.0, 997.4, 574.0 | 587.6, 177.8, 683.1, 276.0 | 27.26 | Current or opposite right slot |
| 1024 × 600 | Ordinary | 02 | 713.6, 26.0, 997.8, 563.1 | 587.3, 177.8, 683.1, 276.0 | 30.51 | Current or opposite right slot |
| 1024 × 600 | Ordinary | 03 | 714.9, 25.9, 998.4, 574.0 | 587.6, 177.8, 683.0, 276.0 | 31.83 | Current or opposite right slot |
| 1024 × 600 | Ordinary | 04 | 715.4, 26.0, 998.1, 539.2 | 587.6, 177.8, 683.2, 276.0 | 32.25 | Current or opposite right slot |
| 1024 × 600 | Reduced | 01 | 701.0, 26.0, 981.0, 574.0 | 587.7, 190.6, 683.0, 275.9 | 18.04 | Current or opposite right slot |
| 1024 × 600 | Reduced | 02 | 701.0, 26.0, 981.0, 563.1 | 587.7, 190.6, 683.0, 275.9 | 18.04 | Current or opposite right slot |
| 1024 × 600 | Reduced | 03 | 701.0, 26.0, 981.0, 574.0 | 587.7, 190.6, 683.0, 275.9 | 18.04 | Current or opposite right slot |
| 1024 × 600 | Reduced | 04 | 701.0, 26.0, 981.0, 539.1 | 587.7, 190.6, 683.0, 275.9 | 18.04 | Current or opposite right slot |
| 960 × 540 | Ordinary | 01 | 656.0, 24.0, 936.0, 516.0 | 552.5, 160.0, 638.7, 248.4 | 17.32 | Narrowed on the same side |
| 960 × 540 | Ordinary | 02 | 655.7, 24.0, 936.0, 516.2 | 552.4, 160.0, 638.7, 248.4 | 17.03 | Narrowed on the same side |
| 960 × 540 | Ordinary | 03 | 655.7, 23.8, 936.0, 516.0 | 552.6, 160.0, 638.6, 248.4 | 17.02 | Narrowed on the same side |
| 960 × 540 | Ordinary | 04 | 655.8, 24.0, 936.0, 516.2 | 552.6, 160.0, 638.7, 248.4 | 17.09 | Narrowed on the same side |
| 960 × 540 | Reduced | 01 | 656.0, 24.0, 936.0, 516.0 | 552.7, 171.5, 638.6, 248.3 | 17.44 | Narrowed on the same side |
| 960 × 540 | Reduced | 02 | 656.0, 24.0, 936.0, 516.0 | 552.7, 171.5, 638.6, 248.3 | 17.44 | Narrowed on the same side |
| 960 × 540 | Reduced | 03 | 656.0, 24.0, 936.0, 516.0 | 552.7, 171.5, 638.6, 248.3 | 17.44 | Narrowed on the same side |
| 960 × 540 | Reduced | 04 | 656.0, 24.0, 936.0, 516.0 | 552.7, 171.5, 638.6, 248.3 | 17.44 | Narrowed on the same side |
| 900 × 650 | Ordinary | 01 | 398.0, 316.0, 829.0, 633.0 | 507.0, 192.9, 609.7, 298.9 | 17.12 | Below, capped |
| 900 × 650 | Ordinary | 02 | 398.0, 316.0, 829.0, 633.0 | 506.8, 192.9, 609.7, 298.9 | 17.14 | Below, capped |
| 900 × 650 | Ordinary | 03 | 398.0, 315.7, 829.0, 633.0 | 507.0, 192.9, 609.7, 298.9 | 16.81 | Below, capped |
| 900 × 650 | Ordinary | 04 | 398.0, 315.7, 829.1, 633.0 | 507.1, 192.8, 609.7, 298.9 | 16.81 | Below, capped |
| 900 × 650 | Reduced | 01 | 398.0, 316.0, 829.0, 633.0 | 507.2, 206.7, 609.6, 298.7 | 17.30 | Below, capped |
| 900 × 650 | Reduced | 02 | 398.0, 316.0, 829.0, 633.0 | 507.2, 206.7, 609.6, 298.7 | 17.30 | Below, capped |
| 900 × 650 | Reduced | 03 | 398.0, 316.0, 829.0, 633.0 | 507.2, 206.7, 609.6, 298.7 | 17.30 | Below, capped |
| 900 × 650 | Reduced | 04 | 398.0, 316.0, 829.0, 633.0 | 507.2, 206.7, 609.6, 298.7 | 17.30 | Below, capped |
| 800 × 500 | Ordinary | 01 | 58.0, 20.0, 392.0, 480.0 | 456.6, 148.2, 536.0, 230.0 | 64.61 | Fixed |
| 800 × 500 | Ordinary | 02 | 58.0, 20.0, 392.0, 480.0 | 456.6, 148.2, 536.1, 230.0 | 64.57 | Fixed |
| 800 × 500 | Ordinary | 03 | 58.0, 20.0, 392.0, 480.0 | 456.6, 148.2, 536.0, 230.0 | 64.64 | Fixed |
| 800 × 500 | Ordinary | 04 | 58.0, 20.0, 392.1, 480.2 | 456.7, 148.2, 536.1, 230.0 | 64.51 | Fixed |
| 800 × 500 | Reduced | 01 | 58.0, 20.0, 392.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 64.79 | Fixed |
| 800 × 500 | Reduced | 02 | 58.0, 20.0, 392.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 64.79 | Fixed |
| 800 × 500 | Reduced | 03 | 58.0, 20.0, 392.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 64.79 | Fixed |
| 800 × 500 | Reduced | 04 | 58.0, 20.0, 392.0, 480.0 | 456.8, 158.9, 535.9, 229.8 | 64.79 | Fixed |
| 641 × 481 | Ordinary | 01 | 16.0, 16.0, 296.0, 465.0 | 359.7, 142.7, 435.7, 221.1 | 63.71 | Fixed |
| 641 × 481 | Ordinary | 02 | 16.0, 16.0, 296.0, 465.0 | 359.7, 142.7, 435.7, 221.1 | 63.71 | Fixed |
| 641 × 481 | Ordinary | 03 | 16.0, 16.0, 296.0, 465.0 | 359.7, 142.7, 435.7, 221.1 | 63.72 | Fixed |
| 641 × 481 | Ordinary | 04 | 16.0, 16.0, 296.0, 465.0 | 359.7, 142.7, 435.8, 221.1 | 63.74 | Fixed |
| 641 × 481 | Reduced | 01 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 | Fixed |
| 641 × 481 | Reduced | 02 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 | Fixed |
| 641 × 481 | Reduced | 03 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 | Fixed |
| 641 × 481 | Reduced | 04 | 16.0, 16.0, 296.0, 465.0 | 359.9, 153.0, 435.6, 221.0 | 63.87 | Fixed |

Across the 64 repaired passage traces, the smallest head clearance was 16.81 px. Each trace contained 81–81 samples spanning 4.00–4.26 seconds. Chrome scheduled the timer every 50 ms. The longest observed interval was 114.0 ms. The browser measured movement in every ordinary-motion case.

### Card 02 stills

The two frames bracket each ordinary-motion measurement. File sizes are in bytes.

| Viewport | Before, start | Before, end | After, start | After, end |
| --- | --- | --- | --- | --- |
| 1440 × 900 | [104,118](r2-finish-before-02-1440x900-start.webp) | [103,128](r2-finish-before-02-1440x900-end.webp) | [105,202](r2-finish-after-02-1440x900-start.webp) | [108,636](r2-finish-after-02-1440x900-end.webp) |
| 1280 × 720 | [88,348](r2-finish-before-02-1280x720-start.webp) | [88,296](r2-finish-before-02-1280x720-end.webp) | [90,296](r2-finish-after-02-1280x720-start.webp) | [89,322](r2-finish-after-02-1280x720-end.webp) |
| 1024 × 768 | [82,360](r2-finish-before-02-1024x768-start.webp) | [81,720](r2-finish-before-02-1024x768-end.webp) | [83,562](r2-finish-after-02-1024x768-start.webp) | [86,030](r2-finish-after-02-1024x768-end.webp) |
| 900 × 650 | [71,082](r2-finish-before-02-900x650-start.webp) | [72,434](r2-finish-before-02-900x650-end.webp) | [69,068](r2-finish-after-02-900x650-start.webp) | [69,822](r2-finish-after-02-900x650-end.webp) |
| 800 × 500 | [46,632](r2-finish-before-02-800x500-start.webp) | [46,540](r2-finish-before-02-800x500-end.webp) | [50,932](r2-finish-after-02-800x500-start.webp) | [51,290](r2-finish-after-02-800x500-end.webp) |

## 3. Private Chrome adapter checkpoint

`scripts/studio-browser-chrome.mjs` starts local Chrome on a DevTools pipe with its own temporary profile. Its synchronous command interface keeps the same page between calls. `node --check scripts/studio-browser-chrome.mjs` exited 0. A separate Node process opened the browser, evaluated `6*7` and received 42, then closed it. That process exited 0 and its profile directory was gone.

The dispatch reached its context checkpoint here. The shared browser helper still needs to select this transport through `ORCA_BIN`. The lifecycle and smoke scripts still need usage examples and real runs through the adapter. The arithmetic check exercised startup, one command and shutdown.

## 4. Verification at handoff

| Verification | Exit | Result |
| --- | ---: | --- |
| Focused Studio layout, stage and panel tests during task 2 | 0 | 93 passed, 0 failed, 0 skipped. |
| Written production browser with `--layout`, before the last capped-heading adjustment | 0 | 83/83 checks, including all 64 passage traces. |
| Written production browser at the affected 900 × 650 viewport after the heading adjustment | 0 | 10/10 checks in ordinary and reduced motion. |

The complete matrix on the final commit is outstanding. It covers typecheck, lint, the serial Studio suite, `test:assistant`, `eval:assistant`, a production build and its script sizes. The three consecutive browser rounds are also outstanding for lifecycle, the 46-check smoke script, both answers variants, the configuration and layout checks, and arrival. The written-answers-off browser comparison of the panel’s words, structure and requests against `8d9e433` is outstanding.

The baseline and its approved assertion repair are in `1ad2a9f`. The moving-head placement, verifier and stills are in `81cb9db`. The final transport checkpoint contains the adapter and this handoff. All tracked edits were within the Studio lane.

### Network and local resources

The Node preload rejected non-loopback sockets and DNS lookups, and logged actual writes to the Messages endpoint. All 130 Messages requests went to the fixture at `http://127.0.0.1:4334`. The audit recorded zero blocked connection attempts. Chrome used a private profile, disabled background networking and had a resolver rule that rejected external hosts. The production builds loaded the six fonts locally with Next telemetry disabled. No verification request went to `api.anthropic.com` or a `vercel.app` address.

All 21 recorded Chrome profiles were absent at handoff. Ports 4333–4336 had zero listeners. Automatic approval review blocked the PowerShell recursive cleanup command under its command policy. Two generated directories remain on disk. The sizes count file contents and omit junction targets.

| Directory | Bytes | Contents |
| --- | ---: | --- |
| `%TEMP%\portfolio-r2-finish-bc0d63` | 154,149,611 | Local logs, font fixtures, scratch builds and captured frames. The archived source has three junctions to this worktree’s `node_modules`, `design` and `public`. |
| `.next` in this worktree | 165,513,185 | The most recent written-answers-on production build. |
