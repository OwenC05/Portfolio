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

## 5. Dimmed sources while a passage is open

The starting production build was `THE7fxugnR5SjhvdYTnFS` from the first worker’s handoff at `f01814f`. The same written fixture asked “What has Owen worked on at LexisNexis?” in every trace. Chrome opened the four passages in rank order. It took at least 81 samples per passage at 50 ms intervals over four seconds after settling. The verifier projected every vertex of the head and face, compared each simultaneously drawn card with their swept envelope, checked the open passage and panel at each sample and checked the painted number and visible title lines in stacking order. A clear card can overlap another card’s glass at the edge. The number of the source and the text of its accessible name remain available in every form.

On the starting build the extension passed 46/83 checks and exited 1. Considering head clearance, open-card or panel overlap and hidden number or title, 75 of 144 orbit dimmed-card traces breached the rule. At 1280 × 720 the predecessor’s end still shows 04 at approximately (452, 342, 665, 552), about 72 px from the head. It is a clear position. On this build’s independent run, with the same question and 02 open, 04 swept (648.3, 205.3, 870.0, 439.3) and reached 0 px. With reduced motion the same card stayed at (663.0, 32.0, 879.0, 245.8), also at 0 px. The original orbit can settle in different slots as its targets and spring positions change. The check reads the rendered card itself and independently projects the meshes. A geometry test reconstructs the reviewed clear positions, including the touching edges of 03 and 04, and requires all three positions to survive exactly. Moving the same 04 over the head requires a full-size repair and preserves the other two positions.

At 960 × 540 with 02 open, the panel ended at x = 378 and the passage began at x = 656. The head spanned (552.54, 159.96, 638.68, 248.44) in 81 samples over 4.005 s. Removing only the excerpt produced three 216 × 131.28 px headings. Above the head there were 127.96 px available. Below it there were 259.56 px. Every heading had a first title line wider than the 62 px of horizontal travel. Even with edge overlap, the leading lines required at least 70.39 px of vertical separation between heading tops, making the three-heading minimum 272.06 px. The coordinator authorised a single row of number buttons in rank order, 8 px apart, when the headings cannot fit. The orbit decision and the open passage keep their existing geometry.

The stage measures the natural card, unchanged heading and original numeral. For each rendered frame it keeps clear cards in place and considers the closest free positions. It tries arrangements at full size before hiding excerpts. When even the headings cannot fit, the row prefers the free space below the head. A settled passage keeps that row available until the reader changes passage or resizes. The dimmed forms use the original buttons, colours and type. Padded edges may overlap. The two card faces’ content areas stay separate. Their native focus outline remains. Closing returns the full cards from their displayed positions using the stage spring, or directly with reduced motion. Threads use the same path calculation and follow the displayed cards.

The final enabled build passed 85/85 layout checks (exit 0), including all 64 open-passage traces and two badge interaction cases. The 144 dimmed-card traces in orbit had a minimum head gap of 16.56 px. The smallest open-card gap across all 64 traces was 17.00 px. Each trace contains 81–81 samples. The longest observed sampling interval was 122.2 ms. The browser checked click, touch and keyboard activation from the badge row, its visible focus outline, accessible names, the 8 px spacing and full cards after Escape in both motion settings.

A scratch stylesheet forced dimmed 04 back to (480, 250) with 02 open at 1024 × 768 in ordinary motion. The unchanged verifier measured (480.0, 250.0, 696.0, 381.3), a 0.00 px gap and exited 1 on card 02. The override existed only in that disposable browser page. The first preparation attempt had a JavaScript quoting error and supplied no geometry result.

The source-level card control assertion still checks the 44 px minimum on the base button. The earlier capped-passage rule appeared before the base rule, so the existing text matcher picked the scoped rule and failed. Moving that scoped declaration immediately after the base selector preserves its specificity and fixes the match. All 46 focused layout and stage tests passed. Three new placement tests cover the reviewed 1280 × 720 frame, the ordered 960 × 540 badge row and the nearest Euclidean move at a corner of the head. The browser assertion for an open card now also requires three clear dimmed cards in orbit. Its original head clearance, reading floor, panel gap, viewport gap, stage mode and accessibility requirements all remain. No assertion was removed or relaxed.

### Dimmed-card traces

Coordinates are the union of each card’s viewport rectangles, ordered left, top, right, bottom in CSS pixels. Each gap is the minimum individual card-to-head-envelope distance. Placement names follow the coordinator’s order. Multiple names mean the card changed placement during that trace. “Fixed” records the inherited fixed layout, for which the new dimmed-card rule does not apply. The original open-card checks still apply there.

| Viewport | Motion | Open | Dimmed | Before bounds | Before gap | After bounds | After gap | Placement in sample order |
| --- | --- | ---: | ---: | --- | ---: | --- | ---: | --- |
| 1440 × 900 | Ordinary | 01 | 02 | 542.8, 123.9, 765.0, 351.2 | 56.94 | 544.2, 122.5, 763.9, 352.9 | 58.09 | current |
| 1440 × 900 | Ordinary | 01 | 03 | 568.4, 352.3, 802.0, 590.1 | 19.99 | 568.1, 349.0, 802.0, 588.3 | 19.97 | current |
| 1440 × 900 | Ordinary | 01 | 04 | 993.1, 608.0, 1220.8, 853.6 | 198.23 | 993.3, 608.0, 1221.6, 854.3 | 197.24 | current |
| 1440 × 900 | Ordinary | 02 | 01 | 542.3, 177.6, 765.3, 418.1 | 56.40 | 541.2, 178.1, 764.5, 417.9 | 57.16 | current |
| 1440 × 900 | Ordinary | 02 | 03 | 652.0, 468.4, 980.0, 778.7 | 54.66 | 583.6, 417.6, 985.7, 766.4 | 17.76 | current, full |
| 1440 × 900 | Ordinary | 02 | 04 | 1001.0, 590.9, 1222.0, 831.7 | 180.88 | 988.1, 591.2, 1222.0, 832.5 | 179.06 | current |
| 1440 × 900 | Ordinary | 03 | 01 | 543.6, 471.8, 767.6, 725.5 | 83.84 | 543.6, 473.8, 768.5, 722.9 | 84.85 | current |
| 1440 × 900 | Ordinary | 03 | 02 | 656.9, 19.3, 876.4, 267.6 | 0.00 | 655.9, 16.6, 875.2, 249.0 | 17.65 | full, current |
| 1440 × 900 | Ordinary | 03 | 04 | 1000.0, 609.9, 1221.3, 860.4 | 199.63 | 1000.1, 611.1, 1220.0, 857.8 | 200.63 | current |
| 1440 × 900 | Ordinary | 04 | 01 | 559.2, 318.3, 784.8, 556.6 | 37.19 | 561.1, 320.9, 784.8, 553.4 | 37.24 | current |
| 1440 × 900 | Ordinary | 04 | 02 | 653.2, 27.1, 877.4, 271.7 | 0.00 | 654.3, 25.2, 877.7, 249.0 | 17.65 | current, full |
| 1440 × 900 | Ordinary | 04 | 03 | 762.0, 555.0, 989.8, 781.2 | 141.26 | 761.6, 550.3, 989.2, 782.8 | 136.62 | current |
| 1280 × 720 | Ordinary | 01 | 02 | 486.6, 52.4, 705.8, 280.5 | 30.95 | 487.6, 50.7, 707.5, 282.0 | 29.17 | current |
| 1280 × 720 | Ordinary | 01 | 03 | 490.6, 282.4, 714.0, 521.5 | 22.72 | 492.0, 289.1, 714.0, 514.0 | 22.77 | current |
| 1280 × 720 | Ordinary | 01 | 04 | 648.3, 456.3, 870.0, 686.5 | 125.04 | 648.9, 471.4, 870.0, 696.3 | 140.20 | full |
| 1280 × 720 | Ordinary | 02 | 01 | 444.0, 105.4, 665.7, 341.8 | 70.79 | 444.0, 105.9, 664.9, 339.7 | 71.55 | current |
| 1280 × 720 | Ordinary | 02 | 03 | 648.0, 439.4, 869.4, 661.4 | 108.23 | 648.0, 437.1, 870.5, 660.2 | 105.89 | current |
| 1280 × 720 | Ordinary | 02 | 04 | 648.3, 205.3, 870.0, 439.3 | 0.00 | 443.0, 337.0, 665.3, 567.5 | 71.65 | current, full |
| 1280 × 720 | Ordinary | 03 | 01 | 444.0, 249.0, 665.9, 483.4 | 70.85 | 444.0, 251.2, 666.0, 480.3 | 70.73 | current |
| 1280 × 720 | Ordinary | 03 | 02 | 492.0, 18.4, 714.0, 256.3 | 22.74 | 492.0, 17.2, 713.9, 255.9 | 22.84 | current |
| 1280 × 720 | Ordinary | 03 | 04 | 648.0, 454.3, 867.5, 685.4 | 123.07 | 648.1, 456.2, 868.0, 682.0 | 124.96 | current |
| 1280 × 720 | Ordinary | 04 | 01 | 490.8, 281.4, 709.9, 509.2 | 26.89 | 491.5, 283.3, 710.0, 507.0 | 26.84 | current |
| 1280 × 720 | Ordinary | 04 | 02 | 443.9, 17.9, 665.5, 264.4 | 71.32 | 443.9, 19.2, 665.8, 264.0 | 70.99 | current |
| 1280 × 720 | Ordinary | 04 | 03 | 647.8, 20.5, 888.3, 695.5 | 0.00 | 647.5, 466.0, 887.5, 694.9 | 134.82 | full, current |
| 1024 × 768 | Ordinary | 01 | 02 | 406.8, 21.5, 634.9, 696.5 | 0.00 | 401.1, 27.3, 635.4, 698.7 | 17.00 | heading, full, current, badge |
| 1024 × 768 | Ordinary | 01 | 03 | 399.5, 9.9, 689.9, 695.3 | 0.00 | 399.5, 16.0, 683.8, 686.9 | 17.00 | current, heading, badge |
| 1024 × 768 | Ordinary | 01 | 04 | 402.1, 229.2, 698.5, 474.2 | 0.00 | 403.5, 370.0, 867.4, 751.8 | 17.00 | heading, badge |
| 1024 × 768 | Ordinary | 02 | 01 | 402.0, 460.2, 623.1, 695.9 | 107.20 | 402.0, 462.9, 623.4, 698.5 | 109.96 | current |
| 1024 × 768 | Ordinary | 02 | 03 | 402.0, 22.6, 623.6, 245.6 | 0.00 | 402.0, 25.2, 623.4, 165.7 | 62.11 | heading |
| 1024 × 768 | Ordinary | 02 | 04 | 474.0, 245.8, 696.0, 478.0 | 0.00 | 475.4, 370.0, 807.0, 732.1 | 17.02 | heading |
| 1024 × 768 | Ordinary | 03 | 01 | 402.0, 457.0, 624.0, 697.1 | 103.99 | 561.6, 370.0, 609.3, 402.0 | 17.00 | badge |
| 1024 × 768 | Ordinary | 03 | 02 | 402.0, 19.0, 623.6, 258.6 | 0.00 | 617.3, 370.0, 653.7, 402.0 | 17.00 | badge |
| 1024 × 768 | Ordinary | 03 | 04 | 474.0, 254.5, 694.6, 479.1 | 0.00 | 661.7, 370.0, 709.4, 402.0 | 17.00 | badge |
| 1024 × 768 | Ordinary | 04 | 01 | 403.1, 468.9, 623.9, 710.7 | 115.86 | 404.6, 459.5, 623.9, 685.5 | 106.44 | current |
| 1024 × 768 | Ordinary | 04 | 02 | 401.9, 9.8, 623.8, 256.9 | 0.00 | 401.9, 16.0, 623.3, 176.9 | 50.92 | heading |
| 1024 × 768 | Ordinary | 04 | 03 | 402.0, 241.1, 695.9, 482.8 | 0.00 | 477.8, 370.0, 807.6, 726.3 | 16.99 | heading |
| 1024 × 600 | Ordinary | 01 | 02 | 401.9, 342.0, 624.0, 576.6 | 65.98 | 561.1, 293.0, 597.6, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 01 | 03 | 402.0, 21.8, 624.0, 247.5 | 0.00 | 605.6, 293.0, 653.2, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 01 | 04 | 477.2, 243.3, 708.4, 481.8 | 0.00 | 661.2, 293.0, 708.9, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 02 | 01 | 402.0, 343.2, 623.3, 575.6 | 67.19 | 554.5, 293.0, 602.4, 325.0 | 17.00 | badge |
| 1024 × 600 | Ordinary | 02 | 03 | 402.0, 25.6, 623.2, 245.6 | 0.00 | 610.2, 293.0, 658.0, 325.0 | 17.00 | badge |
| 1024 × 600 | Ordinary | 02 | 04 | 486.1, 248.7, 708.0, 478.0 | 0.00 | 665.8, 293.0, 713.7, 325.0 | 17.00 | badge |
| 1024 × 600 | Ordinary | 03 | 01 | 402.0, 348.3, 624.2, 584.6 | 72.31 | 561.1, 293.0, 608.8, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 03 | 02 | 402.0, 17.8, 623.8, 256.1 | 0.00 | 616.8, 293.0, 653.2, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 03 | 04 | 486.0, 253.3, 706.4, 476.8 | 0.00 | 661.2, 293.0, 708.9, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 04 | 01 | 403.8, 345.2, 623.9, 572.9 | 69.22 | 561.1, 293.0, 608.8, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 04 | 02 | 401.9, 15.2, 623.7, 255.0 | 0.00 | 616.8, 293.0, 653.2, 325.0 | 16.98 | badge |
| 1024 × 600 | Ordinary | 04 | 03 | 486.0, 243.0, 708.0, 481.5 | 0.00 | 661.2, 293.0, 708.9, 325.0 | 16.98 | badge |
| 960 × 540 | Ordinary | 01 | 02 | 399.0, 291.0, 620.0, 526.0 | 42.54 | 508.2, 265.0, 544.6, 297.0 | 18.35 | badge |
| 960 × 540 | Ordinary | 01 | 03 | 394.1, 19.2, 620.9, 244.5 | 0.00 | 552.6, 265.0, 600.3, 297.0 | 16.56 | badge |
| 960 × 540 | Ordinary | 01 | 04 | 419.4, 240.7, 645.0, 478.8 | 0.00 | 608.3, 265.0, 655.9, 297.0 | 16.56 | badge |
| 960 × 540 | Ordinary | 02 | 01 | 399.0, 291.9, 619.8, 522.8 | 43.43 | 496.8, 265.0, 544.6, 297.0 | 18.29 | badge |
| 960 × 540 | Ordinary | 02 | 03 | 399.0, 21.2, 620.6, 240.6 | 0.00 | 552.4, 265.0, 600.3, 297.0 | 16.57 | badge |
| 960 × 540 | Ordinary | 02 | 04 | 423.0, 245.4, 645.0, 472.9 | 0.00 | 608.1, 265.0, 655.9, 297.0 | 16.57 | badge |
| 960 × 540 | Ordinary | 03 | 01 | 399.0, 297.6, 621.0, 524.1 | 49.16 | 507.9, 265.0, 555.8, 297.0 | 16.57 | badge |
| 960 × 540 | Ordinary | 03 | 02 | 399.0, 17.8, 620.5, 250.8 | 0.00 | 563.6, 265.0, 600.3, 297.0 | 16.57 | badge |
| 960 × 540 | Ordinary | 03 | 04 | 423.0, 251.9, 644.0, 473.9 | 3.42 | 608.0, 265.0, 655.9, 297.0 | 16.57 | badge |
| 960 × 540 | Ordinary | 04 | 01 | 400.0, 297.4, 620.9, 518.9 | 49.00 | 508.0, 265.0, 555.8, 297.0 | 16.56 | badge |
| 960 × 540 | Ordinary | 04 | 02 | 399.0, 16.7, 621.0, 249.2 | 0.00 | 563.7, 265.0, 600.3, 297.0 | 16.56 | badge |
| 960 × 540 | Ordinary | 04 | 03 | 423.0, 241.9, 644.9, 476.0 | 0.00 | 608.2, 265.0, 655.9, 297.0 | 16.56 | badge |
| 900 × 650 | Ordinary | 01 | 02 | 616.5, 49.3, 844.4, 284.0 | 6.77 | 628.0, 283.9, 664.5, 316.0 | 18.26 | badge |
| 900 × 650 | Ordinary | 01 | 03 | 395.0, 16.4, 617.0, 241.9 | 0.00 | 672.5, 283.9, 720.1, 316.0 | 62.73 | badge |
| 900 × 650 | Ordinary | 01 | 04 | 391.4, 25.5, 870.0, 476.4 | 0.00 | 728.1, 283.9, 775.8, 316.0 | 118.39 | badge |
| 900 × 650 | Ordinary | 02 | 01 | 623.0, 73.1, 844.0, 307.0 | 13.28 | 623.0, 48.2, 844.0, 316.0 | 18.26 | heading, badge |
| 900 × 650 | Ordinary | 02 | 03 | 395.0, 20.0, 616.5, 240.2 | 0.00 | 395.0, 18.7, 731.3, 316.0 | 35.53 | heading, badge |
| 900 × 650 | Ordinary | 02 | 04 | 646.8, 14.6, 869.0, 245.3 | 37.05 | 647.0, 147.9, 869.0, 316.0 | 37.26 | heading, badge |
| 900 × 650 | Ordinary | 03 | 01 | 623.0, 81.4, 845.0, 308.9 | 13.28 | 628.0, 284.0, 675.7, 316.0 | 18.26 | badge |
| 900 × 650 | Ordinary | 03 | 02 | 395.0, 16.1, 616.7, 253.3 | 0.00 | 683.7, 284.0, 720.1, 316.0 | 73.92 | badge |
| 900 × 650 | Ordinary | 03 | 04 | 647.0, 23.3, 867.5, 246.7 | 37.29 | 728.1, 284.0, 775.8, 316.0 | 118.39 | badge |
| 900 × 650 | Ordinary | 04 | 01 | 624.1, 78.1, 844.9, 305.0 | 14.29 | 628.0, 283.8, 675.7, 316.0 | 18.29 | badge |
| 900 × 650 | Ordinary | 04 | 02 | 394.9, 12.8, 617.0, 251.0 | 0.00 | 683.7, 283.8, 720.1, 316.0 | 73.95 | badge |
| 900 × 650 | Ordinary | 04 | 03 | 647.0, 10.9, 869.0, 249.1 | 37.20 | 728.1, 283.8, 775.8, 316.0 | 118.42 | badge |
| 800 × 500 | Ordinary | 01 | 02 | 20.0, 32.0, 236.2, 246.1 | 220.42 | 20.0, 32.0, 236.2, 246.1 | 220.45 | Fixed |
| 800 × 500 | Ordinary | 01 | 03 | 20.0, 260.0, 236.0, 473.8 | 222.65 | 20.0, 260.0, 236.0, 473.8 | 222.66 | Fixed |
| 800 × 500 | Ordinary | 01 | 04 | 176.0, 20.0, 392.0, 233.8 | 64.62 | 176.0, 20.0, 392.0, 233.8 | 64.63 | Fixed |
| 800 × 500 | Ordinary | 02 | 01 | 20.0, 20.0, 236.0, 233.8 | 220.56 | 20.0, 20.0, 236.0, 233.8 | 220.56 | Fixed |
| 800 × 500 | Ordinary | 02 | 03 | 20.0, 260.0, 236.0, 473.8 | 222.60 | 20.0, 260.0, 236.0, 473.8 | 222.60 | Fixed |
| 800 × 500 | Ordinary | 02 | 04 | 176.0, 247.7, 392.0, 461.8 | 66.96 | 176.0, 247.7, 392.0, 461.8 | 66.96 | Fixed |
| 800 × 500 | Ordinary | 03 | 01 | 20.0, 20.0, 236.0, 233.8 | 220.64 | 20.0, 20.0, 236.0, 233.8 | 220.64 | Fixed |
| 800 × 500 | Ordinary | 03 | 02 | 20.0, 248.0, 236.0, 461.8 | 221.37 | 20.0, 248.0, 236.0, 461.8 | 221.38 | Fixed |
| 800 × 500 | Ordinary | 03 | 04 | 176.0, 260.0, 392.0, 473.8 | 71.27 | 176.0, 260.0, 392.0, 473.8 | 71.28 | Fixed |
| 800 × 500 | Ordinary | 04 | 01 | 20.0, 20.0, 236.0, 233.8 | 220.65 | 20.0, 20.0, 236.0, 233.8 | 220.65 | Fixed |
| 800 × 500 | Ordinary | 04 | 02 | 20.0, 248.0, 236.0, 461.8 | 221.39 | 20.0, 248.0, 236.0, 461.8 | 221.39 | Fixed |
| 800 × 500 | Ordinary | 04 | 03 | 176.0, 260.0, 392.0, 473.8 | 71.29 | 175.9, 259.8, 392.0, 473.8 | 71.27 | Fixed |
| 641 × 481 | Ordinary | 01 | 02 | 28.0, 16.0, 244.0, 230.1 | 115.71 | 28.0, 16.0, 244.0, 230.1 | 115.71 | Fixed |
| 641 × 481 | Ordinary | 01 | 03 | 28.0, 243.7, 244.0, 457.8 | 117.91 | 28.0, 243.7, 244.0, 457.8 | 117.91 | Fixed |
| 641 × 481 | Ordinary | 01 | 04 | 16.0, 244.0, 232.0, 457.8 | 129.74 | 16.0, 244.0, 232.0, 457.8 | 129.74 | Fixed |
| 641 × 481 | Ordinary | 02 | 01 | 28.0, 16.0, 244.0, 229.8 | 115.71 | 28.0, 16.0, 244.0, 229.8 | 115.71 | Fixed |
| 641 × 481 | Ordinary | 02 | 03 | 28.0, 244.0, 244.0, 457.8 | 117.95 | 28.0, 244.0, 244.0, 457.8 | 117.95 | Fixed |
| 641 × 481 | Ordinary | 02 | 04 | 16.0, 244.0, 232.0, 457.8 | 129.74 | 16.0, 244.0, 232.0, 457.8 | 129.74 | Fixed |
| 641 × 481 | Ordinary | 03 | 01 | 28.0, 16.0, 244.0, 229.8 | 115.72 | 28.0, 16.0, 244.0, 229.8 | 115.72 | Fixed |
| 641 × 481 | Ordinary | 03 | 02 | 28.0, 244.0, 244.0, 457.8 | 117.96 | 28.0, 244.0, 244.0, 457.8 | 117.96 | Fixed |
| 641 × 481 | Ordinary | 03 | 04 | 16.0, 244.0, 232.0, 457.8 | 129.75 | 16.0, 244.0, 232.0, 457.8 | 129.75 | Fixed |
| 641 × 481 | Ordinary | 04 | 01 | 28.0, 16.0, 244.0, 229.8 | 115.74 | 28.0, 16.0, 244.0, 229.8 | 115.74 | Fixed |
| 641 × 481 | Ordinary | 04 | 02 | 28.0, 244.0, 244.0, 457.8 | 117.98 | 28.0, 244.0, 244.0, 457.8 | 117.98 | Fixed |
| 641 × 481 | Ordinary | 04 | 03 | 16.0, 244.0, 232.0, 457.8 | 129.77 | 16.0, 244.0, 232.0, 457.8 | 129.77 | Fixed |
| 1440 × 900 | Reduced | 01 | 02 | 552.7, 138.7, 768.7, 352.5 | 53.55 | 552.7, 138.7, 768.7, 352.5 | 53.55 | current |
| 1440 × 900 | Reduced | 01 | 03 | 583.0, 372.0, 799.0, 585.8 | 23.22 | 583.0, 372.0, 799.0, 585.8 | 23.22 | current |
| 1440 × 900 | Reduced | 01 | 04 | 1003.0, 624.0, 1219.0, 837.8 | 213.75 | 1003.0, 624.0, 1219.0, 837.8 | 213.75 | current |
| 1440 × 900 | Reduced | 02 | 01 | 550.6, 200.1, 766.6, 413.9 | 55.65 | 550.6, 200.1, 766.6, 413.9 | 55.65 | current |
| 1440 × 900 | Reduced | 02 | 03 | 775.0, 564.0, 991.0, 777.8 | 150.29 | 775.0, 564.0, 991.0, 777.8 | 150.29 | current |
| 1440 × 900 | Reduced | 02 | 04 | 1015.0, 612.0, 1231.0, 825.8 | 204.57 | 1015.0, 612.0, 1231.0, 825.8 | 204.57 | current |
| 1440 × 900 | Reduced | 03 | 01 | 550.6, 491.8, 766.6, 705.7 | 95.90 | 550.6, 491.8, 766.6, 705.7 | 95.90 | current |
| 1440 × 900 | Reduced | 03 | 02 | 659.9, 36.0, 875.9, 249.8 | 36.15 | 659.9, 35.2, 875.9, 249.0 | 36.99 | full |
| 1440 × 900 | Reduced | 03 | 04 | 1003.0, 636.0, 1219.0, 849.8 | 225.57 | 1003.0, 636.0, 1219.0, 849.8 | 225.57 | current |
| 1440 × 900 | Reduced | 04 | 01 | 565.0, 340.4, 781.0, 554.2 | 41.25 | 565.0, 340.4, 781.0, 554.2 | 41.25 | current |
| 1440 × 900 | Reduced | 04 | 02 | 659.9, 47.6, 875.9, 261.5 | 24.54 | 659.9, 35.2, 875.9, 249.0 | 36.99 | full |
| 1440 × 900 | Reduced | 04 | 03 | 775.0, 576.0, 991.0, 789.8 | 162.29 | 775.0, 576.0, 991.0, 789.8 | 162.29 | current |
| 1280 × 720 | Reduced | 01 | 02 | 491.8, 63.9, 707.8, 277.8 | 29.09 | 491.8, 63.9, 707.8, 277.8 | 29.09 | current |
| 1280 × 720 | Reduced | 01 | 03 | 495.0, 296.0, 711.0, 509.8 | 25.94 | 495.0, 296.0, 711.0, 509.8 | 25.94 | current |
| 1280 × 720 | Reduced | 01 | 04 | 663.0, 464.0, 879.0, 677.8 | 132.93 | 663.0, 478.3, 879.0, 692.1 | 147.23 | full |
| 1280 × 720 | Reduced | 02 | 01 | 447.0, 120.1, 663.0, 333.9 | 73.94 | 447.0, 120.1, 663.0, 333.9 | 73.94 | current |
| 1280 × 720 | Reduced | 02 | 03 | 651.0, 452.0, 867.0, 665.8 | 120.93 | 651.0, 452.0, 867.0, 665.8 | 120.93 | current |
| 1280 × 720 | Reduced | 02 | 04 | 663.0, 32.0, 879.0, 245.8 | 0.00 | 451.1, 302.4, 667.1, 516.2 | 69.80 | full |
| 1280 × 720 | Reduced | 03 | 01 | 447.0, 263.0, 663.0, 476.9 | 73.94 | 447.0, 263.0, 663.0, 476.9 | 73.94 | current |
| 1280 × 720 | Reduced | 03 | 02 | 495.0, 32.0, 711.0, 245.8 | 25.94 | 495.0, 32.0, 711.0, 245.8 | 25.94 | current |
| 1280 × 720 | Reduced | 03 | 04 | 651.0, 464.0, 867.0, 677.8 | 132.93 | 651.0, 464.0, 867.0, 677.8 | 132.93 | current |
| 1280 × 720 | Reduced | 04 | 01 | 491.8, 263.0, 707.8, 476.9 | 29.09 | 491.8, 263.0, 707.8, 476.9 | 29.09 | current |
| 1280 × 720 | Reduced | 04 | 02 | 495.0, 32.0, 711.0, 245.8 | 25.94 | 495.0, 32.0, 711.0, 245.8 | 25.94 | current |
| 1280 × 720 | Reduced | 04 | 03 | 651.0, 464.0, 867.0, 677.8 | 132.93 | 651.0, 464.0, 867.0, 677.8 | 132.93 | current |
| 1024 × 768 | Reduced | 01 | 02 | 417.0, 482.0, 633.0, 695.8 | 129.10 | 417.0, 482.0, 633.0, 695.8 | 129.10 | current |
| 1024 × 768 | Reduced | 01 | 03 | 405.0, 26.0, 621.0, 239.8 | 4.39 | 405.0, 26.0, 621.0, 157.3 | 86.95 | heading |
| 1024 × 768 | Reduced | 01 | 04 | 405.0, 254.0, 621.0, 467.8 | 0.00 | 469.7, 370.0, 685.7, 501.3 | 17.10 | heading |
| 1024 × 768 | Reduced | 02 | 01 | 405.0, 482.0, 621.0, 695.8 | 129.10 | 405.0, 482.0, 621.0, 695.8 | 129.10 | current |
| 1024 × 768 | Reduced | 02 | 03 | 405.0, 26.0, 621.0, 239.8 | 4.39 | 405.0, 26.0, 621.0, 157.3 | 86.95 | heading |
| 1024 × 768 | Reduced | 02 | 04 | 405.0, 254.0, 621.0, 467.8 | 0.00 | 468.9, 370.0, 684.9, 501.3 | 17.10 | heading |
| 1024 × 768 | Reduced | 03 | 01 | 405.0, 482.0, 621.0, 695.8 | 129.10 | 405.0, 482.0, 621.0, 695.8 | 129.10 | current |
| 1024 × 768 | Reduced | 03 | 02 | 405.0, 26.0, 621.0, 239.8 | 4.39 | 405.0, 26.0, 621.0, 157.3 | 86.95 | heading |
| 1024 × 768 | Reduced | 03 | 04 | 405.0, 254.0, 621.0, 467.8 | 0.00 | 468.9, 370.0, 684.9, 501.3 | 17.10 | heading |
| 1024 × 768 | Reduced | 04 | 01 | 405.0, 482.0, 621.0, 695.8 | 129.10 | 405.0, 482.0, 621.0, 695.8 | 129.10 | current |
| 1024 × 768 | Reduced | 04 | 02 | 405.0, 26.0, 621.0, 239.8 | 4.39 | 405.0, 26.0, 621.0, 157.3 | 86.95 | heading |
| 1024 × 768 | Reduced | 04 | 03 | 405.0, 254.0, 621.0, 467.8 | 0.00 | 468.9, 370.0, 684.9, 501.3 | 17.10 | heading |
| 1024 × 600 | Reduced | 01 | 02 | 405.0, 350.0, 621.0, 563.8 | 74.15 | 553.2, 293.0, 589.6, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 01 | 03 | 405.0, 26.0, 621.0, 239.8 | 0.00 | 597.6, 293.0, 645.3, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 01 | 04 | 477.0, 254.0, 693.0, 467.8 | 0.00 | 653.3, 293.0, 700.9, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 02 | 01 | 405.0, 350.0, 621.0, 563.8 | 74.15 | 542.0, 293.0, 589.6, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 02 | 03 | 405.0, 26.0, 621.0, 239.8 | 0.00 | 597.6, 293.0, 645.3, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 02 | 04 | 477.0, 254.0, 693.0, 467.8 | 0.00 | 653.3, 293.0, 700.9, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 03 | 01 | 405.0, 350.0, 621.0, 563.8 | 74.15 | 553.2, 293.0, 600.8, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 03 | 02 | 405.0, 26.0, 621.0, 239.8 | 0.00 | 608.8, 293.0, 645.3, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 03 | 04 | 477.0, 254.0, 693.0, 467.8 | 0.00 | 653.3, 293.0, 700.9, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 04 | 01 | 405.0, 350.0, 621.0, 563.8 | 74.15 | 553.2, 293.0, 600.8, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 04 | 02 | 405.0, 26.0, 621.0, 239.8 | 0.00 | 608.8, 293.0, 645.3, 325.0 | 17.15 | badge |
| 1024 × 600 | Reduced | 04 | 03 | 477.0, 254.0, 693.0, 467.8 | 0.00 | 653.3, 293.0, 700.9, 325.0 | 17.15 | badge |
| 960 × 540 | Reduced | 01 | 02 | 402.0, 300.0, 618.0, 513.8 | 51.70 | 508.2, 265.0, 544.6, 297.0 | 18.55 | badge |
| 960 × 540 | Reduced | 01 | 03 | 402.0, 24.0, 618.0, 237.8 | 0.00 | 552.6, 265.0, 600.3, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 01 | 04 | 426.0, 252.0, 642.0, 465.8 | 3.70 | 608.3, 265.0, 655.9, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 02 | 01 | 402.0, 300.0, 618.0, 513.8 | 51.70 | 497.0, 265.0, 544.6, 297.0 | 18.55 | badge |
| 960 × 540 | Reduced | 02 | 03 | 402.0, 24.0, 618.0, 237.8 | 0.00 | 552.6, 265.0, 600.3, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 02 | 04 | 426.0, 252.0, 642.0, 465.8 | 3.70 | 608.3, 265.0, 655.9, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 03 | 01 | 402.0, 300.0, 618.0, 513.8 | 51.70 | 508.2, 265.0, 555.8, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 03 | 02 | 402.0, 24.0, 618.0, 237.8 | 0.00 | 563.8, 265.0, 600.3, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 03 | 04 | 426.0, 252.0, 642.0, 465.8 | 3.70 | 608.3, 265.0, 655.9, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 04 | 01 | 402.0, 300.0, 618.0, 513.8 | 51.70 | 508.2, 265.0, 555.8, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 04 | 02 | 402.0, 24.0, 618.0, 237.8 | 0.00 | 563.8, 265.0, 600.3, 297.0 | 16.70 | badge |
| 960 × 540 | Reduced | 04 | 03 | 426.0, 252.0, 642.0, 465.8 | 3.70 | 608.3, 265.0, 655.9, 297.0 | 16.70 | badge |
| 900 × 650 | Reduced | 01 | 02 | 626.0, 59.0, 842.0, 272.8 | 16.39 | 628.0, 58.9, 844.0, 190.2 | 24.69 | heading |
| 900 × 650 | Reduced | 01 | 03 | 398.0, 23.0, 614.0, 236.8 | 0.00 | 398.0, 23.0, 614.0, 154.3 | 52.40 | heading |
| 900 × 650 | Reduced | 01 | 04 | 398.0, 251.0, 614.0, 464.8 | 0.00 | 628.0, 184.7, 844.0, 316.0 | 18.39 | heading |
| 900 × 650 | Reduced | 02 | 01 | 626.0, 83.0, 842.0, 296.8 | 16.39 | 628.0, 83.0, 844.0, 214.3 | 18.39 | heading |
| 900 × 650 | Reduced | 02 | 03 | 398.0, 23.0, 614.0, 236.8 | 0.00 | 398.0, 23.0, 614.0, 154.3 | 52.40 | heading |
| 900 × 650 | Reduced | 02 | 04 | 650.0, 23.0, 866.0, 236.8 | 40.39 | 650.0, 182.7, 866.0, 314.0 | 40.39 | heading |
| 900 × 650 | Reduced | 03 | 01 | 626.0, 83.0, 842.0, 296.8 | 16.39 | 628.0, 83.0, 844.0, 214.3 | 18.39 | heading |
| 900 × 650 | Reduced | 03 | 02 | 398.0, 23.0, 614.0, 236.8 | 0.00 | 398.0, 23.0, 614.0, 154.3 | 52.40 | heading |
| 900 × 650 | Reduced | 03 | 04 | 650.0, 23.0, 866.0, 236.8 | 40.39 | 650.0, 182.7, 866.0, 314.0 | 40.39 | heading |
| 900 × 650 | Reduced | 04 | 01 | 626.0, 83.0, 842.0, 296.8 | 16.39 | 628.0, 83.0, 844.0, 214.3 | 18.39 | heading |
| 900 × 650 | Reduced | 04 | 02 | 398.0, 23.0, 614.0, 236.8 | 0.00 | 398.0, 23.0, 614.0, 154.3 | 52.40 | heading |
| 900 × 650 | Reduced | 04 | 03 | 650.0, 23.0, 866.0, 236.8 | 40.39 | 650.0, 182.7, 866.0, 314.0 | 40.39 | heading |
| 800 × 500 | Reduced | 01 | 02 | 20.0, 32.0, 236.0, 245.8 | 220.79 | 20.0, 32.0, 236.0, 245.8 | 220.79 | Fixed |
| 800 × 500 | Reduced | 01 | 03 | 20.0, 260.0, 236.0, 473.8 | 222.84 | 20.0, 260.0, 236.0, 473.8 | 222.84 | Fixed |
| 800 × 500 | Reduced | 01 | 04 | 176.0, 20.0, 392.0, 233.8 | 64.79 | 176.0, 20.0, 392.0, 233.8 | 64.79 | Fixed |
| 800 × 500 | Reduced | 02 | 01 | 20.0, 20.0, 236.0, 233.8 | 220.79 | 20.0, 20.0, 236.0, 233.8 | 220.79 | Fixed |
| 800 × 500 | Reduced | 02 | 03 | 20.0, 260.0, 236.0, 473.8 | 222.84 | 20.0, 260.0, 236.0, 473.8 | 222.84 | Fixed |
| 800 × 500 | Reduced | 02 | 04 | 176.0, 248.0, 392.0, 461.8 | 67.29 | 176.0, 248.0, 392.0, 461.8 | 67.29 | Fixed |
| 800 × 500 | Reduced | 03 | 01 | 20.0, 20.0, 236.0, 233.8 | 220.79 | 20.0, 20.0, 236.0, 233.8 | 220.79 | Fixed |
| 800 × 500 | Reduced | 03 | 02 | 20.0, 248.0, 236.0, 461.8 | 221.54 | 20.0, 248.0, 236.0, 461.8 | 221.54 | Fixed |
| 800 × 500 | Reduced | 03 | 04 | 176.0, 260.0, 392.0, 473.8 | 71.47 | 176.0, 260.0, 392.0, 473.8 | 71.47 | Fixed |
| 800 × 500 | Reduced | 04 | 01 | 20.0, 20.0, 236.0, 233.8 | 220.79 | 20.0, 20.0, 236.0, 233.8 | 220.79 | Fixed |
| 800 × 500 | Reduced | 04 | 02 | 20.0, 248.0, 236.0, 461.8 | 221.54 | 20.0, 248.0, 236.0, 461.8 | 221.54 | Fixed |
| 800 × 500 | Reduced | 04 | 03 | 176.0, 260.0, 392.0, 473.8 | 71.47 | 176.0, 260.0, 392.0, 473.8 | 71.47 | Fixed |
| 641 × 481 | Reduced | 01 | 02 | 28.0, 16.0, 244.0, 229.8 | 115.87 | 28.0, 16.0, 244.0, 229.8 | 115.87 | Fixed |
| 641 × 481 | Reduced | 01 | 03 | 28.0, 244.0, 244.0, 457.8 | 118.13 | 28.0, 244.0, 244.0, 457.8 | 118.13 | Fixed |
| 641 × 481 | Reduced | 01 | 04 | 16.0, 244.0, 232.0, 457.8 | 129.92 | 16.0, 244.0, 232.0, 457.8 | 129.92 | Fixed |
| 641 × 481 | Reduced | 02 | 01 | 28.0, 16.0, 244.0, 229.8 | 115.87 | 28.0, 16.0, 244.0, 229.8 | 115.87 | Fixed |
| 641 × 481 | Reduced | 02 | 03 | 28.0, 244.0, 244.0, 457.8 | 118.13 | 28.0, 244.0, 244.0, 457.8 | 118.13 | Fixed |
| 641 × 481 | Reduced | 02 | 04 | 16.0, 244.0, 232.0, 457.8 | 129.92 | 16.0, 244.0, 232.0, 457.8 | 129.92 | Fixed |
| 641 × 481 | Reduced | 03 | 01 | 28.0, 16.0, 244.0, 229.8 | 115.87 | 28.0, 16.0, 244.0, 229.8 | 115.87 | Fixed |
| 641 × 481 | Reduced | 03 | 02 | 28.0, 244.0, 244.0, 457.8 | 118.13 | 28.0, 244.0, 244.0, 457.8 | 118.13 | Fixed |
| 641 × 481 | Reduced | 03 | 04 | 16.0, 244.0, 232.0, 457.8 | 129.92 | 16.0, 244.0, 232.0, 457.8 | 129.92 | Fixed |
| 641 × 481 | Reduced | 04 | 01 | 28.0, 16.0, 244.0, 229.8 | 115.87 | 28.0, 16.0, 244.0, 229.8 | 115.87 | Fixed |
| 641 × 481 | Reduced | 04 | 02 | 28.0, 244.0, 244.0, 457.8 | 118.13 | 28.0, 244.0, 244.0, 457.8 | 118.13 | Fixed |
| 641 × 481 | Reduced | 04 | 03 | 16.0, 244.0, 232.0, 457.8 | 129.92 | 16.0, 244.0, 232.0, 457.8 | 129.92 | Fixed |

### Ordinary-motion end frames

| Viewport | Open passage | WebP bytes |
| --- | ---: | ---: |
| 1024 × 768 | 02 | [80,072](r2-finish-dimmed-02-1024x768.webp) |
| 1280 × 720 | 02 | [91,568](r2-finish-dimmed-02-1280x720.webp) |
| 1440 × 900 | 02 | [105,210](r2-finish-dimmed-02-1440x900.webp) |
| 900 × 650 | 02 | [54,656](r2-finish-dimmed-02-900x650.webp) |
| 960 × 540 | 02 | [53,804](r2-finish-dimmed-02-960x540.webp) |
| 1440 × 900 | 03 | [109,552](r2-finish-dimmed-03-1440x900.webp) |
| 1280 × 720 | 04 | [87,864](r2-finish-dimmed-04-1280x720.webp) |
| 1440 × 900 | 04 | [102,892](r2-finish-dimmed-04-1440x900.webp) |

## 6. Both older verifiers through private Chrome

The shared helper selects the repository’s private DevTools transport when the ORCA_BIN path resolves to scripts/studio-browser-chrome.mjs. Both scripts document the PowerShell invocation with a private page handle and evidence directory. Each command in a script uses the same page. The helper closes its Chrome process and profile when the checks finish. The existing external executable option continues to use its command-line interface.

On the first adapter run against the switch-off production build, lifecycle passed 181/183 and exited 1. After same-document navigation from Contact, the canvas was already back at y = 0 in a visible document, yet its loop still reported suspended with 38 earlier draws. The reduced-motion keyboard switch also recorded a 120 ms outgoing fade after the browser’s query had become true. The page subscribes to both IntersectionObserver and media-query changes. A DevTools navigation or emulation reply can precede delivery of those browser updates. The adapter now completes these two commands after two animation frames and the following task. The verifier still requires a visible, drawing room and zero fades under reduced motion. A second run passed 182/183. Both timing cases passed, but the card-count check read the scene before it published the frame following the finished source-search DOM. The lifecycle script now waits for the canvas render counter to advance once after completion, then applies the original four-card, rank-label and expansion assertions. The renderer writes its visible-card count in that frame. All original assertions remain.

| Script on switch-off production build RPMmNPyGLlkyTjJrjCrZc | Exit | Checks | Private profiles closed and removed |
| --- | ---: | ---: | ---: |
| node scripts/verify-studio-assistant-lifecycle.mjs private <evidence-directory> | 0 | 183/183 | 2 |
| node scripts/verify-studio-assistant-browser.mjs private <evidence-directory> | 0 | 46/46 | 1 |

The lifecycle visibility case launches a second isolated Chrome. All three profiles were absent after the two passing runs, as were the four profiles from the two earlier lifecycle attempts. The verifier processes used 127.0.0.1:4335 and the checked-in adapter. They issued no Orca CLI or embedded-browser command. The dimmed-card work and its eight review frames are in b783a09.

## 7. Final verification

The first switch-on run on 8dbfb4f caught a fixture that did not trigger desktop scrolling. At 1440 × 900 the original long question measured 472.91 px tall. The first answer line began at 508.89 px in a 587 px panel body, so it was already visible at scrollTop 0. The assertion requires the panel to scroll partway to show the first line. The good-answer fixture now uses wide words within the question length limit. A focused browser probe measured a 944.64 px question, scrollTop 419 of 671 px and a visible first line at 561.63 px. The original scroll, focus, citation and typography assertions all passed on that probe. Only this fixture input changed.

### Three consecutive browser runs

The final executable revision is `33d57a6`. It differs from `8dbfb4f` only in the written “good” question and this report. Lifecycle, smoke and arrival used a private copy of the switch-off production build `D2eot53J6TcmaggtLI-xY` on port 4335. All 145 copied runtime and public files matched their source bytes. The SHA-256 of the sorted path, length and file-hash manifest was `1a4aa3306abeaac51cdac469d2c440e5307a149d0340a7b43fdec9b295df134f`. Those three scripts and their inputs are identical across both revisions. The three switch-off runs also preceded the fixture edit. Their only Studio case uses the “off” question, whose bytes are identical. The switch-on, layout and configuration repetitions ran from the committed fixture edit.

Each cell gives passed/total, process exit code and elapsed seconds. The two older scripts used `ORCA_BIN=./scripts/studio-browser-chrome.mjs`, a private page and a separate evidence directory for every run.

| Browser command | Run 1 | Run 2 | Run 3 |
| --- | --- | --- | --- |
| `node scripts/verify-studio-assistant-lifecycle.mjs private <directory>` | 183/183 · 0 · 137 s | 183/183 · 0 · 134 s | 183/183 · 0 · 133 s |
| `node scripts/verify-studio-assistant-browser.mjs private <directory>` | 46/46 · 0 · 25 s | 46/46 · 0 · 25 s | 46/46 · 0 · 26 s |
| `node scripts/verify-studio-answers-browser.mjs --off` | 4/4 · 0 · 12 s | 4/4 · 0 · 11 s | 4/4 · 0 · 11 s |
| `node scripts/verify-studio-answers-browser.mjs --on` | 38/38 · 0 · 201 s | 38/38 · 0 · 201 s | 38/38 · 0 · 200 s |
| `node scripts/verify-studio-answers-browser.mjs --layout` | 85/85 · 0 · 371 s | 85/85 · 0 · 365 s | 85/85 · 0 · 363 s |
| `node scripts/verify-studio-answers-browser.mjs --config` | 8/8 · 0 · 73 s | 8/8 · 0 · 75 s | 8/8 · 0 · 73 s |
| `node scripts/verify-studio-arrival-browser.mjs --runs=1 --url=http://127.0.0.1:4335/` | 19/19 · 0 · 69 s | 19/19 · 0 · 63 s | 19/19 · 0 · 59 s |

The answers totals count logged viewport cases. Each switch-on run covered a workbench submission and 18 Studio outcomes at both 1440 × 900 and 390 × 844. The original citation controls, focus, copy, live-region, type and scroll assertions ran inside those cases. Switch-on recorded 36, 35 and 36 requests to the loopback fixture. Every switch-off run recorded zero. Each configuration run built both the missing-key and unlisted-model cases and recorded zero requests in both. The asset boundary check inspected 41 static assets and four prerendered HTML/RSC files per build variant. Each arrival run covered the legacy redirect, seven desktop modes, nine phone modes and the two natural-visit reloads.

Each layout run measured 64 open passages and 144 dimmed cards in orbit, with 81 samples per opening. All three also verified the 960 × 540 badge controls in ordinary and reduced motion. Each made 38 fixture requests across the three layout variants.

| Layout run | Minimum open-card gap | Minimum orbit dimmed-card gap | Longest observed sampling interval |
| --- | ---: | ---: | ---: |
| 1 | 16.97 px | 16.56 px | 118.9 ms |
| 2 | 16.93 px | 16.56 px | 107.3 ms |
| 3 | 16.90 px | 16.56 px | 102.7 ms |

### Final command matrix

Both the first matrix on `8dbfb4f` and the final matrix on `33d57a6` passed all seven commands. The table records the final run with written answers off on Node 24.21.0.

| Command | Exit | Elapsed | Result |
| --- | ---: | ---: | --- |
| `npm run typecheck` | 0 | 6 s | Generated route types and zero TypeScript diagnostics. |
| `npm run lint` | 0 | 3 s | Zero ESLint warnings and errors. Next printed its `next lint` deprecation notice. |
| CI Studio command in section 1 with `--test-concurrency=1` | 0 | 108 s | 280 passed, 0 failed, 0 skipped. |
| `npm run test:assistant` | 0 | 16 s | 246 passed, 0 failed, 0 skipped. |
| `npm run eval:assistant` | 0 | 1 s | 17/17 retrieval fixtures passed, supported-topic recall at four was 1.00. |
| `npm run build` | 0 | 25 s | 15/15 static pages. Build ID `ST4uizOZCRhCcBQ5FHHbr`. Browserslist reported the age of its local data. |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 3 s | 30 all-route scripts, 1,746,955 bytes raw, 513,143 gzip, 436,142 Brotli. |

Compared with the branch baseline in section 1, the total grew by 8,502 bytes raw, 3,220 gzip and 2,820 Brotli. The budget configuration is unchanged.

### Written answers off against 8d9e433

The reference was the join lane’s capture of production build `us4B7Ho1mw7fX63r4md1k`. The candidate was the final switch-off build `ST4uizOZCRhCcBQ5FHHbr`. Its capture used the reference script with one import change to launch this branch’s private Chrome. The original capture convention masks elapsed time in text and omits inline style. Both runs recorded the empty panel, source results, an open passage and no match at 1440 × 900 and 390 × 844.

All eight chat-panel DOM subtrees matched exactly, including every captured attribute and text node. The entire surrounding results tree also matched in element names, nesting, child order and text. All four requests matched in path, method, content type and exact JSON body. The two questions per viewport were “What has Owen worked on at LexisNexis?” and “Which submarines explored Neptune?”. The comparison exited 0. The two independently projected records, containing those trees and requests, were each 37,522 bytes with SHA-256 `2dc032cc33f7ff8150dbe9fec3005cb4b481481afd94b7341b91ec431bc49efb`.

An additional strict comparison of every attribute across the entire surrounding stage exited 1. The raw files have different hashes. All differences were outside the chat panel. There were 32 per-run ID values on source cards and their buttons, two SVG thread states, six SVG path values and one stage-mode value. On the phone’s source-results frame the reference recorded `orbit` and the candidate recorded `fallback`. Both captured `fallback` in the empty state and `orbit` with the passage open. Capture proceeds as soon as the result status appears and the stage writes its frame state separately. The retained comparison lists every differing attribute.

### Assertions, network and cleanup

In this second dispatch the existing open-card assertion gained the dimmed-card requirements. The lifecycle assertion still requires four rendered cards after retrieval and now waits for the next render. The desktop scroll assertion uses a question long enough to exercise it. Every earlier assertion remains in force. The preceding dispatch’s two desktop token replacements, added compact assertions and replacement of the single-frame open-card measure are documented in sections 1 and 2.

For this dispatch the Node preload rejected non-loopback connections and DNS lookups, logged actual Messages sends, disabled Next telemetry and loaded the verified font responses from disk. Chrome disabled background networking, used no proxy and could resolve only loopback targets. The audit logged 390 Messages requests to `127.0.0.1:4334` and 28 to the local fixture on `127.0.0.1:4338` during earlier geometry probes. It recorded zero blocked attempts. No request from verification reached `api.anthropic.com` or a `vercel.app` address. Written variants used only the fixture credential and stub, with zero model calls.

All 67 recorded Chrome profiles were absent at shutdown. Ports 4333–4338 had zero listeners. The private runtime copy, duplicate screenshots and temporary profile parent were removed. The two directories below remain for local inspection.

| Location | Files | Bytes | Contents |
| --- | ---: | ---: | --- |
| `%TEMP%\portfolio-r2-finish-second-ebd86f` | 177 | 3,323,151 | Commands, logs, geometry and network receipts, per-run check JSON and the switch-off capture. |
| This worktree’s `.next` | 198 | 169,199,093 | Final switch-off production build, including its caches. |

The first worker’s scratch directory and its junctions remain in place as requested. Its size at handoff appears in section 4. This dispatch committed the dimmed-card change in `b783a09`, the private verifier wiring in `8dbfb4f` and the long-question fixture in `33d57a6`. The final commit adds these verification receipts. All tracked changes stayed in the assigned files. This completes the checks listed as outstanding in section 4.

## 8. Movement on the starting build, 1 December

The production build at `6707ad9` with written answers enabled exited 0 in 34 s. Every answer came from the loopback stub. With the stage still at that revision, `node scripts/verify-studio-answers-browser.mjs --layout` exited 1 in 451 s. It passed 100 of 149 cases. The original cases passed 84/85. At 1024 × 600 with 02 open the ordinary-motion open passage came within 15.01 px of the viewport edge, against the existing 16 px minimum. The new motion cases passed 16/64. All 32 ordinary-motion openings failed, as did 16 reduced-motion openings.

The sampler records all four cards’ displayed top-left corners on each animation frame. A capturing click listener takes the starting rectangles before the button opens its passage. Two preceding frames establish incoming velocity. The verifier gives the returned orbit 1.2 s before each opening. Each trace had 201–291 frames and continued for 4.01–5.54 s after the existing open-passage settle detector. The separate 50 ms mesh and glass measurements still run for at least 81 samples. They now also project the body, collar, cap, both mittens and the base light’s quad through the drawn camera.

For stiffness 150 and damping 17, the stage’s semi-implicit Euler spring peaks at 5.74 times a unit step per second with a 1/120 s integration step. The per-frame limit is `(5.74 × 1.10 × click-to-rest distance + incoming speed) × min(0.050, frame seconds + 1/120) + 2` CSS pixels. The 10% speed margin, one substep for frame phase, and 2 px for transform rounding and bob are included in the figures below. Every ordinary-motion interval is checked individually, including the open card. At rest, the dimmed limit is 0.5 px per frame. Reduced motion allows one direct move, counting changes larger than two 0.01 px transform quanta.

| Viewport, 02 open | Card | Largest frame move | Limit on that frame | Largest after settling | Forms from activation |
| --- | ---: | ---: | ---: | ---: | --- |
| 1440 × 900 | 03 | 432.92 px | 164.60 px | 2.84 px | full |
| 1024 × 768 | 02 (open) | 130.98 px | 15.71 px | 4.87 px | full |
| 1024 × 768 | 03 | 474.30 px | 140.49 px | 474.30 px | full → heading → full → heading |
| 1024 × 768 | 04 | 592.15 px | 55.51 px | 500.01 px | full → heading |
| 960 × 540 | 04 | 333.34 px | 20.25 px | 0.04 px | full → heading → badge |
| 900 × 650 | 01 | 539.39 px | 43.00 px | 0.05 px | full → badge → heading → badge |
| 900 × 650 | 04 | 432.20 px | 58.70 px | 0.05 px | full → heading → badge → heading → badge |

At both 960 × 540 and 1024 × 600, all three dimmed cards moved twice under reduced motion on every opening. The new checks count transitions between painted full, heading and badge forms. A full card that changes between its own place and another full-size place retains its form. No existing assertion was replaced or removed.

## 9. A neutral orbit slot for each passage

The first one-decision implementation passed all 11 focused motion cases. Five ordinary-motion geometry cases still failed. The tail of the spring could travel just past a seat into a neighbouring card or briefly disturb the 8 px badge spacing. A card now stops on each axis at the first crossing of its resting edge. Until contact it uses the existing 150/17 spring, with the existing 1/120 s substeps and 50 ms frame cap. The closing movement uses the original spring back to the live orbit.

That first implementation also put dimmed 04 at (451, 303) with 02 open at 1280 × 720. The reviewed image put it near (449, 340). The coordinator clarified that every window must use the orbit slot at the robot’s neutral point. The same side, order and form should stay within about 20 px of a reviewed frame. Any larger difference goes back for visual judgment with its actual position and a full frame. He also confirmed that the hold stills should show the moving robot and threads, with identical card positions.

The stage now solves the open passage and its sibling slots from the desktop camera’s authored focus, eye and lens. On the rendered robot with idle motion off, the sources pose raises the visor by 0.01235 projected scene units from the focus and puts the tray 0.53822 units below the visor. Their centres lie within one pixel of the vertical focus axis at the five measured sizes. A regression test independently checks the resulting heights against those mesh projections to 0.03 px. The current window’s lens scale converts these dimensions to CSS pixels. The placement has no viewport-specific positions, fixture text or source IDs.

Opening, replacing the answer or resizing measures the final panel and the open passage after its width and text wrapping take effect. Each dimmed card keeps its clear neutral slot or chooses a full face, heading or numbered row. Within a form the solver prefers space clear of the body, then distance to the neutral slot. Both faces’ numbers and title lines are protected when focus changes their stacking order. When no body-clear full-size space exists a card can still cover the torso at full size. The ordered badge row first tries the space below the base light. The stage caches the decision and uses the live robot to draw the threads. Its handoff from the painted corner preserves the position through a change in card size. A change of form cross-fades the old and new glass for 180 ms. Only the incoming button is interactive or present in the accessibility tree. Reduced motion puts it directly in its seat.

### Robot measurements

The browser projected the vertices of the torso, cap, collar and both mittens and the four vertices of the base-light quad over four seconds per opening. The table gives the union across the four starting-build openings and both motion settings. All numbers are viewport CSS pixels. The placement envelope rounds outward around the shared camera focus, using viewport height as the lens scale. The body spans −0.086 to +0.092 heights horizontally and +0.049 to +0.165 vertically. The bottom of the light is at +0.210 heights.

| Viewport | Torso and arms, left / top / right / bottom | Lowest light edge |
| --- | --- | ---: |
| 1440 × 900 | 817.28 / 406.29 / 973.74 / 505.20 | 545.89 |
| 1280 × 720 | 732.94 / 325.11 / 858.68 / 404.42 | 437.05 |
| 1024 × 768 | 570.77 / 346.58 / 703.48 / 430.74 | 465.36 |
| 960 × 540 | 549.71 / 243.83 / 644.01 / 303.32 | 327.79 |
| 900 × 650 | 503.69 / 293.35 / 616.13 / 364.59 | 393.89 |

The neutral-position probe passed all 43 cases it collected. All four cards moved 0.00 px after settling in each of 14 measured openings. This included ordinary-motion passage 02 at 1366 × 768, 1536 × 864 and 1920 × 1080. The exploratory process later exited 1 when its reduced-motion 1366 × 768 visit timed out opening Ask, before a passage was opened there. The final scoped layout and stage tests passed 49/49. The one replaced assertion had pinned the badge row to the chest, 16 px below the head. Its replacement requires the measured base-light floor, the head gap and torso clearance. The original spacing, order, form and panel checks remain.

## 10. Verification and frames

The executable revision is `5656a02`. Its first full layout run passed 151/151 in 442 s. It recorded 70,772 card-to-card-frame intervals across 64 openings. Every card held its position throughout the four-second post-settle window. The closest open passage was 17.11 px from the moving head envelope. The closest dimmed card in orbit was 16.995 px away.

### Reviewed compositions and stills

The three full frames below retain the forms, reading order and sides of the robot in the reviewed images. Each row matches the numeral and heading against the earlier WebP by normalised cross-correlation. The reference corner is inferred from that image registration, rounded to the nearest pixel. Correlations ranged from 0.858 to 0.987. Distances are Euclidean CSS pixels. The site computes each seat from the neutral projection at the current size.

| Frame | Card | Earlier corner | Neutral corner | Change (x, y) | Distance |
| --- | ---: | --- | --- | --- | ---: |
| 1440 × 900, 02 open | 01 | 548.8, 180.1 | 550.8, 200.1 | 2, 20 | 20.1 |
| 1440 × 900, 02 open | 02 | 1001, 191.2 | 1006, 207.2 | 5, 16 | 16.8 |
| 1440 × 900, 02 open | 03 | 762, 543 | 775, 564 | 13, 21 | 24.7 |
| 1440 × 900, 02 open | 04 | 1005, 597 | 1015, 612 | 10, 15 | 18.0 |
| 1280 × 720, 02 open | 01 | 449, 108.1 | 447, 120.1 | -2, 12 | 12.2 |
| 1280 × 720, 02 open | 02 | 884.1, 80.9 | 889.1, 88.9 | 5, 8 | 9.4 |
| 1280 × 720, 02 open | 03 | 649, 440 | 651, 452 | 2, 12 | 12.2 |
| 1280 × 720, 02 open | 04 | 449.1, 340.4 | 451.1, 319.4 | 2, -21 | 21.1 |
| 1280 × 720, 04 open | 01 | 491.1, 285 | 492.1, 263 | 1, -22 | 22.0 |
| 1280 × 720, 04 open | 02 | 445, 31 | 495, 32 | 50, 1 | 50.0 |
| 1280 × 720, 04 open | 03 | 654, 467 | 651, 464 | -3, -3 | 4.2 |
| 1280 × 720, 04 open | 04 | 886.1, 87.9 | 889.1, 100.9 | 3, 13 | 13.3 |

The largest difference for the coordinator to judge is dimmed 02 with 04 open at 1280 × 720. It rests at (495, 32), 50 px to the right of its reviewed corner. The other differences just above 20 px are dimmed 01 (22.0 px) in that frame, dimmed 04 (21.1 px) with 02 open at 1280 × 720, and dimmed 01 (20.1 px) and 03 (24.7 px) with 02 open at 1440 × 900. Each remains full size.

The two hold images are independent ordinary-motion screenshots taken one and three seconds after 02 settled. All four card rectangles matched exactly, including their dimensions. The robot, thread particles and glass shimmer continued to move. The glide images use the last compositor capture available at each requested instant. The zero image shows the frame already on screen on activation. The measured compositor timestamps relative to the click were −14, +119, +219 and +486 ms for the requested 0, 120, 250 and 500 ms.

| Capture | Dimensions | Bytes |
| --- | --- | ---: |
| [r2-finish3-dimmed-02-1024x768.webp](r2-finish3-dimmed-02-1024x768.webp) | 1024 × 768 | 81,522 |
| [r2-finish3-dimmed-02-1280x720.webp](r2-finish3-dimmed-02-1280x720.webp) | 1280 × 720 | 93,476 |
| [r2-finish3-dimmed-02-1440x900.webp](r2-finish3-dimmed-02-1440x900.webp) | 1440 × 900 | 110,972 |
| [r2-finish3-dimmed-02-900x650.webp](r2-finish3-dimmed-02-900x650.webp) | 900 × 650 | 65,272 |
| [r2-finish3-dimmed-02-960x540.webp](r2-finish3-dimmed-02-960x540.webp) | 960 × 540 | 54,438 |
| [r2-finish3-dimmed-03-1440x900.webp](r2-finish3-dimmed-03-1440x900.webp) | 1440 × 900 | 110,606 |
| [r2-finish3-dimmed-04-1280x720.webp](r2-finish3-dimmed-04-1280x720.webp) | 1280 × 720 | 91,474 |
| [r2-finish3-dimmed-04-1440x900.webp](r2-finish3-dimmed-04-1440x900.webp) | 1440 × 900 | 104,986 |
| [r2-finish3-glide-1440x900-0.webp](r2-finish3-glide-1440x900-0.webp) | 1440 × 900 | 93,390 |
| [r2-finish3-glide-1440x900-120.webp](r2-finish3-glide-1440x900-120.webp) | 1440 × 900 | 94,678 |
| [r2-finish3-glide-1440x900-250.webp](r2-finish3-glide-1440x900-250.webp) | 1440 × 900 | 104,002 |
| [r2-finish3-glide-1440x900-500.webp](r2-finish3-glide-1440x900-500.webp) | 1440 × 900 | 112,022 |
| [r2-finish3-hold-1024x768-a.webp](r2-finish3-hold-1024x768-a.webp) | 1024 × 768 | 80,614 |
| [r2-finish3-hold-1024x768-b.webp](r2-finish3-hold-1024x768-b.webp) | 1024 × 768 | 80,734 |

### Three consecutive frame traces

All three full layout runs passed 151/151. Each covered four openings at eight desktop sizes in both motion settings, plus the existing phone answer cases. Each compared the four final poses across motion settings on all 32 ordinary/reduced pairs. The final positions and forms also matched exactly across repetitions. Across all 212,032 measured card intervals, the largest movement after settling was 0.00 px. No dimmed card changed form more than once. In reduced motion no dimmed card moved more than once. The verifier observed both glass forms during ordinary-motion 180 ms cross-fades, retained the real button’s accessible name and checked the return from the badge row by click, tap and keyboard. Focusing a different source kept every seat. Resizing to 960 × 540 and back restored the same 1024 × 768 composition.

| Run | Exit | Checks | Frames per opening | Per-card frame intervals | Smallest open / dimmed head gaps | Post-settle recording |
| ---: | ---: | ---: | ---: | ---: | --- | --- |
| 1 | 0 | 151/151 | 252–329 | 70,772 | 17.112 / 16.995 px | 4,013–5,009.6 ms |
| 2 | 0 | 151/151 | 269–281 | 70,816 | 17.112 / 16.995 px | 4,012.4–4,046.1 ms |
| 3 | 0 | 151/151 | 257–280 | 70,444 | 17.112 / 16.995 px | 4,010.7–4,045.6 ms |

Each run also took 5,184 mesh and glass samples. The measured torso, mittens and base light stayed inside their respective derived envelopes in all 15,552 samples. Of the 144 dimmed orbit-card records per run, 140 cleared the swept body box. The four covering records were card 04 at 1024 × 768, with 01 or 03 open, in both motion settings. In those two openings the space beneath the reading card was 130.48 and 106.48 px, respectively, against a 131.28 px heading height. The seated full card kept its own place. With 02 open at that size, 04 rested below the reader and the body stayed visible. The ordinary-motion 1024 × 600 reader that had breached the viewport margin in section 8 now had 26 px clearance.

Each card cell gives its form and top-left (x, y), largest single-frame move / limit on that same frame, largest movement after settling, and whether its glass covered the swept torso-and-arms box. Each maximum is over all three runs. The reduced-motion limit is one direct placement. “Own full” is the original full-size neutral slot. “Relocated full” retains the whole face at a different position. “Fixed full” is the inherited small-window layout. Distances and positions are CSS pixels.

### Ordinary motion by passage

| Viewport | Open | Card 01 | Card 02 | Card 03 | Card 04 |
| --- | ---: | --- | --- | --- | --- |
| 1440 × 900 | 01 | open (1006.0, 195.2) · 86.90 / 125.04 · 0.00 · clear | own full (552.9, 138.7) · 26.05 / 39.22 · 0.00 · clear | own full (583.0, 372.0) · 83.89 / 120.65 · 0.00 · clear | own full (1003.0, 624.0) · 52.55 / 77.06 · 0.00 · clear |
| 1440 × 900 | 02 | own full (550.8, 200.1) · 31.06 / 39.37 · 0.00 · clear | open (1006.0, 207.2) · 84.96 / 101.89 · 0.00 · clear | own full (775.0, 564.0) · 119.23 / 142.17 · 0.00 · clear | own full (1015.0, 612.0) · 61.67 / 75.01 · 0.00 · clear |
| 1440 × 900 | 03 | own full (550.8, 491.8) · 31.04 / 47.13 · 0.00 · clear | relocated full (660.1, 35.2) · 3.84 / 7.64 · 0.00 · clear | open (1006.0, 183.2) · 32.29 / 49.19 · 0.00 · clear | own full (1003.0, 636.0) · 56.72 / 84.36 · 0.00 · clear |
| 1440 × 900 | 04 | own full (565.2, 340.4) · 2.42 / 6.78 · 0.00 · clear | relocated full (660.1, 35.2) · 1.81 / 5.41 · 0.00 · clear | own full (775.0, 576.0) · 105.48 / 148.69 · 0.00 · clear | open (1006.0, 219.2) · 22.04 / 33.07 · 0.00 · clear |
| 1280 × 720 | 01 | open (889.1, 88.9) · 62.03 / 117.76 · 0.00 · clear | own full (492.1, 63.9) · 5.13 / 12.31 · 0.00 · clear | own full (495.0, 296.0) · 59.77 / 113.34 · 0.00 · clear | relocated full (431.1, 478.3) · 65.68 / 124.51 · 0.00 · clear |
| 1280 × 720 | 02 | own full (447.0, 120.1) · 27.66 / 43.14 · 0.00 · clear | open (889.1, 88.9) · 71.31 / 106.49 · 0.00 · clear | own full (651.0, 452.0) · 76.25 / 113.27 · 0.00 · clear | relocated full (451.1, 319.4) · 74.99 / 111.86 · 0.00 · clear |
| 1280 × 720 | 03 | own full (447.0, 263.0) · 5.80 / 13.24 · 0.00 · clear | own full (495.0, 32.0) · 1.51 / 4.56 · 0.00 · clear | open (889.1, 64.9) · 4.29 / 10.73 · 0.00 · clear | own full (651.0, 464.0) · 34.59 / 68.30 · 0.00 · clear |
| 1280 × 720 | 04 | own full (492.1, 263.0) · 0.38 / 2.84 · 0.00 · clear | own full (495.0, 32.0) · 0.78 / 3.77 · 0.00 · clear | own full (651.0, 464.0) · 79.23 / 117.05 · 0.00 · clear | open (889.1, 100.9) · 39.41 / 59.05 · 0.00 · clear |
| 1024 × 768 | 01 | open (715.0, 63.7) · 75.28 / 101.58 · 0.00 · clear | own full (417.0, 482.0) · 123.96 / 165.47 · 0.00 · clear | heading (405.0, 26.0) · 90.02 / 120.15 · 0.00 · clear | heading (469.7, 370.0) · 66.15 / 89.31 · 0.00 · covered |
| 1024 × 768 | 02 | own full (405.0, 482.0) · 2.74 / 6.66 · 0.00 · clear | open (715.0, 74.2) · 6.68 / 12.99 · 0.00 · clear | heading (405.0, 26.0) · 76.46 / 118.10 · 0.00 · clear | heading (604.9, 611.3) · 106.73 / 163.79 · 0.00 · clear |
| 1024 × 768 | 03 | own full (405.0, 482.0) · 1.48 / 4.66 · 0.00 · clear | heading (405.0, 26.0) · 30.71 / 53.29 · 0.00 · clear | open (715.0, 39.7) · 27.90 / 49.52 · 0.00 · clear | heading (468.9, 370.0) · 33.63 / 57.76 · 0.00 · covered |
| 1024 × 768 | 04 | own full (405.0, 482.0) · 1.67 / 4.97 · 0.00 · clear | heading (405.0, 26.0) · 56.47 / 86.37 · 0.00 · clear | heading (604.9, 599.3) · 53.28 / 81.45 · 0.00 · clear | open (715.0, 86.2) · 56.80 / 86.40 · 0.00 · clear |
| 1024 × 600 | 01 | open (701.0, 26.0) · 37.74 / 45.55 · 0.00 · clear | badge (553.2, 366.0) · 40.97 / 49.32 · 0.00 · clear | badge (597.6, 366.0) · 108.92 / 126.41 · 0.00 · clear | badge (653.3, 366.0) · 34.54 / 41.80 · 0.00 · clear |
| 1024 × 600 | 02 | badge (542.0, 366.0) · 36.74 / 73.17 · 0.00 · clear | open (701.0, 26.0) · 61.00 / 120.03 · 0.00 · clear | badge (597.6, 366.0) · 52.56 / 103.08 · 0.00 · clear | badge (653.3, 366.0) · 16.82 / 34.94 · 0.00 · clear |
| 1024 × 600 | 03 | badge (553.2, 366.0) · 53.50 / 72.39 · 0.00 · clear | badge (608.8, 366.0) · 41.27 / 56.60 · 0.00 · clear | open (701.0, 26.0) · 58.96 / 79.87 · 0.00 · clear | badge (653.3, 366.0) · 24.62 / 34.37 · 0.00 · clear |
| 1024 × 600 | 04 | badge (553.2, 366.0) · 36.15 / 71.78 · 0.00 · clear | badge (608.8, 366.0) · 28.46 / 57.17 · 0.00 · clear | badge (653.3, 366.0) · 58.31 / 114.58 · 0.00 · clear | open (701.0, 26.0) · 45.04 / 88.22 · 0.00 · clear |
| 960 × 540 | 01 | open (656.0, 24.0) · 22.67 / 33.81 · 0.00 · clear | badge (508.2, 330.0) · 24.72 / 36.90 · 0.00 · clear | badge (552.6, 330.0) · 78.03 / 110.48 · 0.00 · clear | badge (608.3, 330.0) · 25.18 / 37.33 · 0.00 · clear |
| 960 × 540 | 02 | badge (497.0, 330.0) · 42.17 / 72.65 · 0.00 · clear | open (656.0, 24.0) · 60.13 / 102.89 · 0.00 · clear | badge (552.6, 330.0) · 52.97 / 90.17 · 0.00 · clear | badge (608.3, 330.0) · 17.02 / 30.77 · 0.00 · clear |
| 960 × 540 | 03 | badge (508.2, 330.0) · 65.57 / 84.09 · 0.00 · clear | badge (563.8, 330.0) · 42.00 / 55.04 · 0.00 · clear | open (656.0, 24.0) · 63.64 / 82.11 · 0.00 · clear | badge (608.3, 330.0) · 27.32 / 36.18 · 0.00 · clear |
| 960 × 540 | 04 | badge (508.2, 330.0) · 47.26 / 70.18 · 0.00 · clear | badge (563.8, 330.0) · 30.62 / 46.64 · 0.00 · clear | badge (608.3, 330.0) · 68.22 / 100.73 · 0.00 · clear | open (656.0, 24.0) · 50.74 / 75.04 · 0.00 · clear |
| 900 × 650 | 01 | open (398.0, 316.0) · 21.48 / 32.14 · 0.00 · covered | heading (628.0, 58.9) · 2.13 / 5.38 · 0.00 · clear | heading (398.0, 23.0) · 82.81 / 116.63 · 0.00 · clear | heading (628.0, 184.7) · 51.91 / 74.36 · 0.00 · clear |
| 900 × 650 | 02 | heading (626.0, 52.0) · 95.80 / 135.93 · 0.00 · clear | open (398.0, 316.0) · 76.31 / 108.15 · 0.00 · covered | heading (398.0, 23.0) · 82.58 / 117.06 · 0.00 · clear | heading (650.0, 168.7) · 57.63 / 82.68 · 0.00 · clear |
| 900 × 650 | 03 | heading (626.0, 52.0) · 107.38 / 133.36 · 0.00 · clear | heading (398.0, 23.0) · 59.23 / 74.88 · 0.00 · clear | open (398.0, 316.0) · 63.10 / 79.62 · 0.00 · covered | heading (650.0, 168.7) · 65.86 / 82.53 · 0.00 · clear |
| 900 × 650 | 04 | heading (626.0, 52.0) · 105.44 / 133.55 · 0.00 · clear | heading (398.0, 23.0) · 58.02 / 74.98 · 0.00 · clear | heading (650.0, 168.7) · 29.45 / 38.78 · 0.00 · clear | open (398.0, 316.0) · 36.79 / 48.18 · 0.00 · covered |
| 800 × 500 | 01 | open (58.0, 20.0) · 16.13 / 33.09 · 0.00 · clear | fixed full (20.0, 32.0) · 36.41 / 72.21 · 0.00 · clear | fixed full (20.0, 260.0) · 0.00 / 0.00 · 0.00 · clear | fixed full (176.0, 20.0) · 21.38 / 43.23 · 0.00 · clear |
| 800 × 500 | 02 | fixed full (20.0, 20.0) · 27.20 / 42.91 · 0.00 · clear | open (58.0, 20.0) · 44.76 / 69.32 · 0.00 · clear | fixed full (20.0, 260.0) · 0.00 / 0.00 · 0.00 · clear | fixed full (176.0, 248.0) · 46.46 / 71.87 · 0.00 · clear |
| 800 × 500 | 03 | fixed full (20.0, 20.0) · 14.97 / 26.76 · 0.00 · clear | fixed full (20.0, 248.0) · 14.97 / 26.76 · 0.00 · clear | open (58.0, 20.0) · 23.33 / 40.56 · 0.00 · clear | fixed full (176.0, 260.0) · 26.52 / 45.84 · 0.00 · clear |
| 800 × 500 | 04 | fixed full (20.0, 20.0) · 43.79 / 51.25 · 0.00 · clear | fixed full (20.0, 248.0) · 43.79 / 51.25 · 0.00 · clear | fixed full (176.0, 260.0) · 43.79 / 51.25 · 0.00 · clear | open (58.0, 20.0) · 11.18 / 14.58 · 0.00 · clear |
| 641 × 481 | 01 | open (16.0, 16.0) · 1.34 / 4.22 · 0.00 · clear | fixed full (28.0, 16.0) · 21.85 / 38.18 · 0.00 · clear | fixed full (28.0, 244.0) · 21.88 / 38.23 · 0.00 · clear | fixed full (16.0, 244.0) · 0.00 / 0.00 · 0.00 · clear |
| 641 × 481 | 02 | fixed full (28.0, 16.0) · 0.39 / 2.53 · 0.00 · clear | open (16.0, 16.0) · 43.51 / 62.16 · 0.00 · clear | fixed full (28.0, 244.0) · 43.51 / 62.16 · 0.00 · clear | fixed full (16.0, 244.0) · 0.00 / 0.00 · 0.00 · clear |
| 641 × 481 | 03 | fixed full (28.0, 16.0) · 0.19 / 2.32 · 0.00 · clear | fixed full (28.0, 244.0) · 0.00 / 0.00 · 0.00 · clear | open (16.0, 16.0) · 0.00 / 0.00 · 0.00 · clear | fixed full (16.0, 244.0) · 0.00 / 0.00 · 0.00 · clear |
| 641 × 481 | 04 | fixed full (28.0, 16.0) · 0.19 / 2.32 · 0.00 · clear | fixed full (28.0, 244.0) · 0.00 / 0.00 · 0.00 · clear | fixed full (16.0, 244.0) · 22.02 / 38.33 · 0.00 · clear | open (16.0, 16.0) · 22.02 / 38.33 · 0.00 · clear |

### Reduced motion by passage

| Viewport | Open | Card 01 | Card 02 | Card 03 | Card 04 |
| --- | ---: | --- | --- | --- | --- |
| 1440 × 900 | 01 | open (1006.0, 195.2) · 464.34 / direct · 0.00 · clear | own full (552.9, 138.7) · 140.51 / direct · 0.00 · clear | own full (583.0, 372.0) · 460.14 / direct · 0.00 · clear | own full (1003.0, 624.0) · 283.62 / direct · 0.00 · clear |
| 1440 × 900 | 02 | own full (550.8, 200.1) · 141.02 / direct · 0.00 · clear | open (1006.0, 207.2) · 381.13 / direct · 0.00 · clear | own full (775.0, 564.0) · 533.58 / direct · 0.00 · clear | own full (1015.0, 612.0) · 271.83 / direct · 0.00 · clear |
| 1440 × 900 | 03 | own full (550.8, 491.8) · 152.09 / direct · 0.00 · clear | relocated full (660.1, 35.2) · 12.45 / direct · 0.00 · clear | open (1006.0, 183.2) · 166.50 / direct · 0.00 · clear | own full (1003.0, 636.0) · 295.62 / direct · 0.00 · clear |
| 1440 × 900 | 04 | own full (565.2, 340.4) · 0.18 / direct · 0.00 · clear | relocated full (660.1, 35.2) · 12.45 / direct · 0.00 · clear | own full (775.0, 576.0) · 545.20 / direct · 0.00 · clear | open (1006.0, 219.2) · 121.22 / direct · 0.00 · clear |
| 1280 × 720 | 01 | open (889.1, 88.9) · 433.76 / direct · 0.00 · clear | own full (492.1, 63.9) · 32.07 / direct · 0.00 · clear | own full (495.0, 296.0) · 424.26 / direct · 0.00 · clear | relocated full (431.1, 478.3) · 475.04 / direct · 0.00 · clear |
| 1280 × 720 | 02 | own full (447.0, 120.1) · 149.79 / direct · 0.00 · clear | open (889.1, 88.9) · 398.22 / direct · 0.00 · clear | own full (651.0, 452.0) · 419.83 / direct · 0.00 · clear | relocated full (451.1, 319.4) · 427.86 / direct · 0.00 · clear |
| 1280 × 720 | 03 | own full (447.0, 263.0) · 44.85 / direct · 0.00 · clear | own full (495.0, 32.0) · 0.00 / direct · 0.00 · clear | open (889.1, 64.9) · 34.98 / direct · 0.00 · clear | own full (651.0, 464.0) · 269.67 / direct · 0.00 · clear |
| 1280 × 720 | 04 | own full (492.1, 263.0) · 0.22 / direct · 0.00 · clear | own full (495.0, 32.0) · 0.00 / direct · 0.00 · clear | own full (651.0, 464.0) · 430.16 / direct · 0.00 · clear | open (889.1, 100.9) · 219.32 / direct · 0.00 · clear |
| 1024 × 768 | 01 | open (715.0, 63.7) · 520.68 / direct · 0.00 · clear | own full (417.0, 482.0) · 477.90 / direct · 0.00 · clear | heading (405.0, 26.0) · 441.23 / direct · 0.00 · clear | heading (469.7, 370.0) · 350.03 / direct · 0.00 · covered |
| 1024 × 768 | 02 | own full (405.0, 482.0) · 0.00 / direct · 0.00 · clear | open (715.0, 74.2) · 35.90 / direct · 0.00 · clear | heading (405.0, 26.0) · 441.23 / direct · 0.00 · clear | heading (604.9, 611.3) · 618.45 / direct · 0.00 · clear |
| 1024 × 768 | 03 | own full (405.0, 482.0) · 0.00 / direct · 0.00 · clear | heading (405.0, 26.0) · 323.11 / direct · 0.00 · clear | open (715.0, 39.7) · 298.35 / direct · 0.00 · clear | heading (468.9, 370.0) · 349.88 / direct · 0.00 · covered |
| 1024 × 768 | 04 | own full (405.0, 482.0) · 0.00 / direct · 0.00 · clear | heading (405.0, 26.0) · 323.11 / direct · 0.00 · clear | heading (604.9, 599.3) · 284.32 / direct · 0.00 · clear | open (715.0, 86.2) · 315.78 / direct · 0.00 · clear |
| 1024 × 600 | 01 | open (701.0, 26.0) · 120.07 / direct · 0.00 · clear | badge (553.2, 366.0) · 149.03 / direct · 0.00 · clear | badge (597.6, 366.0) · 390.78 / direct · 0.00 · clear | badge (653.3, 366.0) · 124.74 / direct · 0.00 · clear |
| 1024 × 600 | 02 | badge (542.0, 366.0) · 273.82 / direct · 0.00 · clear | open (701.0, 26.0) · 438.85 / direct · 0.00 · clear | badge (597.6, 366.0) · 390.78 / direct · 0.00 · clear | badge (653.3, 366.0) · 124.74 / direct · 0.00 · clear |
| 1024 × 600 | 03 | badge (553.2, 366.0) · 267.31 / direct · 0.00 · clear | badge (608.8, 366.0) · 204.46 / direct · 0.00 · clear | open (701.0, 26.0) · 296.00 / direct · 0.00 · clear | badge (653.3, 366.0) · 124.74 / direct · 0.00 · clear |
| 1024 × 600 | 04 | badge (553.2, 366.0) · 267.31 / direct · 0.00 · clear | badge (608.8, 366.0) · 204.46 / direct · 0.00 · clear | badge (653.3, 366.0) · 421.01 / direct · 0.00 · clear | open (701.0, 26.0) · 332.79 / direct · 0.00 · clear |
| 960 × 540 | 01 | open (656.0, 24.0) · 96.02 / direct · 0.00 · clear | badge (508.2, 330.0) · 110.33 / direct · 0.00 · clear | badge (552.6, 330.0) · 341.07 / direct · 0.00 · clear | badge (608.3, 330.0) · 109.88 / direct · 0.00 · clear |
| 960 × 540 | 02 | badge (497.0, 330.0) · 262.21 / direct · 0.00 · clear | open (656.0, 24.0) · 375.09 / direct · 0.00 · clear | badge (552.6, 330.0) · 341.07 / direct · 0.00 · clear | badge (608.3, 330.0) · 109.88 / direct · 0.00 · clear |
| 960 × 540 | 03 | badge (508.2, 330.0) · 255.67 / direct · 0.00 · clear | badge (563.8, 330.0) · 164.58 / direct · 0.00 · clear | open (656.0, 24.0) · 254.00 / direct · 0.00 · clear | badge (608.3, 330.0) · 109.88 / direct · 0.00 · clear |
| 960 × 540 | 04 | badge (508.2, 330.0) · 255.67 / direct · 0.00 · clear | badge (563.8, 330.0) · 164.58 / direct · 0.00 · clear | badge (608.3, 330.0) · 369.04 / direct · 0.00 · clear | open (656.0, 24.0) · 282.03 / direct · 0.00 · clear |
| 900 × 650 | 01 | open (398.0, 316.0) · 91.00 / direct · 0.00 · covered | heading (628.0, 58.9) · 1.98 / direct · 0.00 · clear | heading (398.0, 23.0) · 356.79 / direct · 0.00 · clear | heading (628.0, 184.7) · 230.07 / direct · 0.00 · clear |
| 900 × 650 | 02 | heading (626.0, 52.0) · 421.94 / direct · 0.00 · clear | open (398.0, 316.0) · 343.56 / direct · 0.00 · covered | heading (398.0, 23.0) · 356.79 / direct · 0.00 · clear | heading (650.0, 168.7) · 252.21 / direct · 0.00 · clear |
| 900 × 650 | 03 | heading (626.0, 52.0) · 421.94 / direct · 0.00 · clear | heading (398.0, 23.0) · 230.82 / direct · 0.00 · clear | open (398.0, 316.0) · 241.75 / direct · 0.00 · covered | heading (650.0, 168.7) · 252.21 / direct · 0.00 · clear |
| 900 × 650 | 04 | heading (626.0, 52.0) · 421.94 / direct · 0.00 · clear | heading (398.0, 23.0) · 230.82 / direct · 0.00 · clear | heading (650.0, 168.7) · 118.90 / direct · 0.00 · clear | open (398.0, 316.0) · 137.00 / direct · 0.00 · covered |
| 800 × 500 | 01 | open (58.0, 20.0) · 118.00 / direct · 0.00 · clear | fixed full (20.0, 32.0) · 266.44 / direct · 0.00 · clear | fixed full (20.0, 260.0) · 0.00 / direct · 0.00 · clear | fixed full (176.0, 20.0) · 156.46 / direct · 0.00 · clear |
| 800 × 500 | 02 | fixed full (20.0, 20.0) · 156.00 / direct · 0.00 · clear | open (58.0, 20.0) · 256.73 / direct · 0.00 · clear | fixed full (20.0, 260.0) · 0.00 / direct · 0.00 · clear | fixed full (176.0, 248.0) · 266.44 / direct · 0.00 · clear |
| 800 × 500 | 03 | fixed full (20.0, 20.0) · 156.00 / direct · 0.00 · clear | fixed full (20.0, 248.0) · 156.00 / direct · 0.00 · clear | open (58.0, 20.0) · 242.99 / direct · 0.00 · clear | fixed full (176.0, 260.0) · 276.26 / direct · 0.00 · clear |
| 800 × 500 | 04 | fixed full (20.0, 20.0) · 156.00 / direct · 0.00 · clear | fixed full (20.0, 248.0) · 156.00 / direct · 0.00 · clear | fixed full (176.0, 260.0) · 156.00 / direct · 0.00 · clear | open (58.0, 20.0) · 39.85 / direct · 0.00 · clear |
| 641 × 481 | 01 | open (16.0, 16.0) · 14.00 / direct · 0.00 · clear | fixed full (28.0, 16.0) · 228.00 / direct · 0.00 · clear | fixed full (28.0, 244.0) · 228.32 / direct · 0.00 · clear | fixed full (16.0, 244.0) · 0.00 / direct · 0.00 · clear |
| 641 × 481 | 02 | fixed full (28.0, 16.0) · 2.00 / direct · 0.00 · clear | open (16.0, 16.0) · 228.32 / direct · 0.00 · clear | fixed full (28.0, 244.0) · 228.32 / direct · 0.00 · clear | fixed full (16.0, 244.0) · 0.00 / direct · 0.00 · clear |
| 641 × 481 | 03 | fixed full (28.0, 16.0) · 2.00 / direct · 0.00 · clear | fixed full (28.0, 244.0) · 0.00 / direct · 0.00 · clear | open (16.0, 16.0) · 0.00 / direct · 0.00 · clear | fixed full (16.0, 244.0) · 0.00 / direct · 0.00 · clear |
| 641 × 481 | 04 | fixed full (28.0, 16.0) · 2.00 / direct · 0.00 · clear | fixed full (28.0, 244.0) · 0.00 / direct · 0.00 · clear | fixed full (16.0, 244.0) · 228.00 / direct · 0.00 · clear | open (16.0, 16.0) · 228.00 / direct · 0.00 · clear |

## 11. Opening overlap at 1440 × 900, 3 December

With 02 open, the current glide covered more than half of dimmed 03 for 148.1 ms. It also crossed 04, whose covered area stayed below half throughout the trace. On the starting stage all sampled frames left both dimmed cards clear of the open glass.

| What 02 covered | Starting stage `365f084` · ms | Frames | Neutral seats `5656a02` · ms | Frames |
| --- | ---: | ---: | ---: | ---: |
| Any of the head envelope | 223.0 | 5 | 211.8 | 7 |
| Any of dimmed 03 | 0 | 0 | 244.0 | 9 |
| More than half of dimmed 03 | 0 | 0 | 148.1 | 4 |
| Any of dimmed 04 | 0 | 0 | 211.8 | 7 |
| More than half of dimmed 04 | 0 | 0 | 0 | 0 |

The saved activation and coordinator logs contained summaries. To recover the glass dimensions, one focused ordinary-motion opening ran on each local production build. The exported `365f084` has the `6707ad9` stage with the trace checks. Both exports built with exit 0 and both captures exited 0. Each asked the LexisNexis question once and received the same 527-character answer from the fixture. Before opening 02, the four card corners on the two builds matched within 4.77 CSS px. Section 10's three complete layout runs still apply to `5656a02`.

Each sample used the displayed card rectangles and that revision's `desktopHead` envelope, from (819, 265) to (967, 415). In overlapping frames the open glass had stacking order 6 and both dimmed cards had order 2. Any positive intersection counted. The half-area test divided the intersection by the dimmed card's area in that frame. The click frame is frame 0. Durations extend from the first overlapping frame to the first clear frame. Each non-zero interval began at the click and occurred only once.

The starting capture had 234 samples over 4,502.3 ms. The current capture had 174 over 4,521.3 ms. Their median frame intervals were 17.6 and 24.2 ms. The 11.2 ms difference in head clearance is within one frame at either cadence. The longer coverage of 03 and 04 was reported to the coordinator before the command matrix. The approved reveal and flight paths stayed in place. The full 1280 × 720 frames in section 10 include dimmed 02's 50 px shift for the coordinator's composition review.

## 12. Verification on `5656a02`

The seven commands ran once on the checked-out executable revision with Node 24.21.0. The switch-off production build was `4W_sRiS2-z9yCVwTaEF54`. The separate enabled export used for the opening trace and switch-on browser checks was `MY7mbtxrg9nhbMljEQV1K`.

| Command | Exit | Elapsed | Result |
| --- | ---: | ---: | --- |
| `npm run typecheck` | 0 | 9 s | Generated route types. Zero TypeScript diagnostics. |
| `npm run lint` | 0 | 4 s | Zero ESLint errors or warnings. Next printed its existing deprecation notice. |
| CI Studio command in section 1 with `--test-concurrency=1` | 0 | 115 s | 280 passed, 0 failed, 0 skipped. |
| `npm run test:assistant` | 0 | 18 s | 249 passed, 0 failed, 0 skipped. |
| `npm run eval:assistant` | 0 | 1 s | 17/17 retrieval fixtures. Supported-topic recall at four was 1.00. |
| `npm run build` | 0 | 31 s | Generated all 15 static pages. Browserslist reported the age of its local data. |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 3 s | 30 scripts across all routes. 1,749,333 bytes raw, 514,058 gzip and 436,949 Brotli. |

The script total grew by 2,378 bytes raw, 915 gzip and 807 Brotli from section 7, under the same budget configuration.

### Browser checks

| Command | Exit | Elapsed | Result |
| --- | ---: | ---: | --- |
| `node scripts/verify-studio-answers-browser.mjs --on` | 0 | 201 s | 38/38 viewport cases. 36 requests reached the loopback fixture. |
| `node scripts/verify-studio-answers-browser.mjs --off` | 0 | 12 s | 4/4 viewport cases. Zero fixture requests. |
| `node scripts/verify-studio-answers-browser.mjs --config` | 0 | 61 s | 8/8 across missing-credential and unlisted-model builds. Zero fixture requests on either build. |
| `node scripts/verify-studio-assistant-lifecycle.mjs private <evidence-directory>` | 0 | 133 s | 183/183 through private Chrome, including the separate visibility profile. |
| `node scripts/verify-studio-assistant-browser.mjs private <evidence-directory>` | 0 | 23 s | 46/46 through private Chrome. |
| `node scripts/verify-studio-arrival-browser.mjs --runs=1 --url=http://127.0.0.1:4335/` | 0 | 55 s | 19/19. One legacy redirect, seven desktop modes, nine phone modes and two natural-visit reloads. |

Each of the four answer configurations checked 41 static assets and four prerendered HTML/RSC files. Lifecycle, smoke and arrival ran against the worktree's switch-off build on port 4335. Both older verifiers selected `scripts/studio-browser-chrome.mjs` through `ORCA_BIN`. The three `--layout` runs recorded in section 10 each exited 0 with 151/151 checks, in 442, 436 and 439 s. The resumed run used fresh receipts for the matrix and the six browser commands above.

### Written answers off against `8d9e433`

The join lane's saved capture came from reference build `us4B7Ho1mw7fX63r4md1k`. The section 7 capture script recorded the candidate once, using private Chrome. It exited 0 after 5 s. At both 1440 × 900 and 390 × 844 it captured the empty panel, LexisNexis results, an open passage and the no-match response. It omitted inline styles and masked elapsed-time text as in the reference.

The comparison exited 0. All eight chat-panel subtrees matched in captured attributes, words and structure. The surrounding results tree matched in element names, nesting, child order and words. All four requests matched in path, method, content type and exact JSON body. Both 37,522-byte comparison records had SHA-256 `2dc032cc33f7ff8150dbe9fec3005cb4b481481afd94b7341b91ec431bc49efb`.

The additional byte-for-byte comparison of the whole stage exited 1. All 36 differences were outside the panel. Cards and buttons contributed 16 per-run ID values each. In the 390 × 844 open frame one SVG thread group had state `dim` in the reference and `off` in the candidate, with three differing SVG path values. The raw captures were 272,961 and 272,412 bytes respectively. The local receipts include both hashes and the attribute comparison.

### Assertion changes

Across `6707ad9..5656a02`, one existing assertion changed. The 960 × 540 badge-row test had required each badge's top to equal the bottom of `desktopHead` plus 16 px. The approved preference puts the row beneath the base glow when there is room. Each badge now has to start exactly at `desktopBody(view).glowBottom`, keep at least 16 px below the head and clear the torso and arms. The test still requires the badge form, its original width, rank order, an 8 px gap and clearance from the open card and panel. All other existing assertions remain. Section 1 records the two typography replacements that predate this starting revision.

The resumed pass changed only the report and added the 14 WebPs. All 14 decoded at their named dimensions, ranging from 54,438 to 112,022 bytes each (1,278,186 bytes in total).

### Network and local files

The production builds used the six font files on disk, with Next telemetry disabled and npm offline. The enabled variants used a fixture credential and the local stub. The Node preload rejected external DNS and socket destinations and logged Messages sends. All 38 sends went to `127.0.0.1:4334` (one per crossing and 36 during `--on`). All 20 observed Node connections were to loopback. The preload logged zero blocked destinations. In the separate 1 December records, the starting layout run and the three retained final layout runs each sent 38 requests to the same stub.

All 12 private Chrome sessions disabled proxies and background networking, with a resolver rule that rejected external names. Their NetLogs recorded 223 TCP connections, all to `127.0.0.1` on ports 4333 and 4335. Chrome initiated 238 background URL lookups for Google services. Every one ended with `ERR_NAME_NOT_RESOLVED`. Its UDP socket setup events included an external IPv6 address, with zero UDP send events. No browser URL job targeted `api.anthropic.com` or a `vercel.app` host. No verification request left the machine and no model was called.

All 12 recorded Chrome profile paths were absent after their scripts completed. Both Git exports and the temporary profile parent were removed. Ports 4333 through 4338 had zero listeners at shutdown. These sizes count file contents and exclude junction targets.

| Location | Files | Bytes | Contents |
| --- | ---: | ---: | --- |
| `%TEMP%\portfolio-r2-resume-f1e37fa4` | 93 | 22,458,375 | Fresh command receipts, full crossing traces, browser evidence, switch-off capture and comparison, and 12 compressed Chrome NetLogs verified against their original SHA-256 hashes. |
| `%TEMP%\portfolio-r2-finish3-01c36f59` | 398 | 43,975,075 | Earlier worker's folder, 41.94 MiB. Its interrupted matrix receipts were excluded from this verification. |
| This worktree's `.next` | 230 | 172,686,950 | Switch-off production build and caches. |
| `%TEMP%\portfolio-r2-finish-bc0d63` | 467 | 154,149,611 | Earlier handoff, including its three junctions. |
| `%TEMP%\portfolio-r2-finish-second-ebd86f` | 177 | 3,323,151 | Section 7 handoff. |

The executable changes are in `365f084` and `5656a02`. The local report commit adds the remaining measurements and all 14 review frames. The coordinator has the transient coverage figures and the full frames for the outstanding composition review.
