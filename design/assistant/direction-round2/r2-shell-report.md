# Round 2 studio shell

30 November 2026. Branch `OwenC05/r2-shell` started at `0001ddc`. The page now opens the two reviewed sheets in one native dialog. The shell takes its arrival, first-move and typography state from `StudioExperience`. The assistant suite passes all 168 tests. The same 80 scene tests fail before and after this lane.

## Arrival, fonts and open choices

- The scripted first paint shows Owen’s introduction and section links while the scene loads. The scene receives the initial motion preference, visit decision and project selection on its first mount. Session storage records the visit once. Blocked storage permits a first visit. A project deep link, Ask opened before readiness, or reduced motion suppresses the move. The second sentence and drag hint step back after room input, a look control, a project or Ask.
- The scene’s settlement callback releases the invitation tag. A **3,000 ms** fallback starts at readiness if the scene never calls back. This is a shell recovery limit. In a fresh Chrome session on this branch, readiness to settlement took 3,009 ms. Reloading went directly from loading to settled. The integrated camera timing still needs checking.
- **Remove `?sheet=rail|screen` after the owner chooses the project presentation.** The default is `rail`. **Remove `?type=park` after the owner chooses the type pair.** The default is Besley with Hanken Grotesk. Both switches are read in one mount effect. Unsupported values use the named defaults.
- The route uses `next/font/google` with normal Besley at 400 and 500, normal Hanken Grotesk at 400, 500, 600 and 700, and normal National Park at those same four weights. The loader uses the Latin preload subset, block display and the reviewed fallback stacks. National Park has preload disabled. The Windows build emitted nine local WOFF2 files, with two default-family Latin files marked for preload and no explicit font preload links in the static HTML. The built font rules all point to local files. The browser showed the selected families and recorded zero Google Fonts requests.

## Checks

Native Windows, Node 24.21.0, npm 11.19.0, locked dependencies. The before column is the untouched lane checkout. The after column is `622575d`. The build and type generation ran serially in each checkout.

| Command | Before | After |
| --- | --- | --- |
| `npm ci` | Exit 0, 396 added, 397 audited | Exit 0, 396 added, 397 audited |
| `npm run typecheck` | Exit 0, 0 errors | Exit 0, 0 errors |
| Serial studio CPU command below | Exit 1, 165 passed, 80 failed | Exit 1, 165 passed, 80 failed |
| `npm run test:assistant` | Exit 1, 139 passed, 20 failed | Exit 0, 168 passed, 0 failed |
| `npm run eval:assistant` | Exit 0, 17 passed, 0 failed | Exit 0, 17 passed, 0 failed |
| `npm run lint` | Exit 0, 0 errors, 2 Google font link warnings | Exit 0, 0 errors, 0 warnings |
| `npm run build -- --no-lint` | Exit 0, 16/16 static pages generated | Exit 0, 16/16 static pages generated |
| `node .github/scripts/measure-studio-js-budget.mjs` after the CI build | Exit 0, 30 files | Exit 0, 31 files |

The CI assistant command joins the test and evaluation with `&&`. Its exit codes are 1 and 0 respectively. The baseline evaluation was also run independently. Supported-topic recall at four was 1.0 in both evaluations. The additional final `npm run build` with lint enabled exited 0, generated 16/16 static pages, and its budget command exited 0 with the same totals as the CI build.

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

Both CPU runs had 74 controller failures, four motion failures and two robot failures. Those belong to the camera, motion and look lanes respectively. The baseline assistant failures comprised 19 calls to the missing window event dispatcher and one missing shell effect. Neither API was added to those fakes.

### All-route static JavaScript

| Build | Files | Raw bytes | Gzip bytes | Brotli bytes |
| --- | ---: | ---: | ---: | ---: |
| Shipped `6f11d6e` | 30 | 1,712,969 | 502,030 | 426,779 |
| Imported lane `0001ddc` | 30 | 1,737,294 | 509,627 | 433,436 |
| Finished lane `622575d` | 31 | 1,738,371 | 510,104 | 433,772 |
| Change from shipped | +1 | +25,402 | +8,074 | +6,993 |
| Change from lane start | +1 | +1,077 | +477 | +336 |

`git archive` exported `6f11d6e` to a temporary directory outside the repository. Installation, the production build and the same measurement script each exited 0 there. These totals sum independent compression of every generated static JS file across all routes. The existing budget script and ceilings were used throughout.

## Browser evidence

Both supplied scripts ran unmodified on an owned Orca page against the production server on port 4324, build `TMCM5VKifp2FNrIeBod0c`.

| Script | Exit | Result |
| --- | ---: | --- |
| `scripts/verify-studio-assistant-browser.mjs` | 1 | Two checks passed. The third targeted the old desktop “Ask about Owen’s work” dock button, which is hidden in the reviewed layout. Its calibrated pointer click missed. |
| `scripts/verify-studio-assistant-lifecycle.mjs` | 1 | The first assertion expected the idle render count to stay fixed. It advanced from 72 to 83 over the sampled 500 ms. |

Later assertions in those scripts did not execute. Separate checks on the same Orca page exercised the visible robot tag by keyboard, question-field focus, Escape and focus return to the tag. Previous and next updated the project hash and heading. Back closed the rail and returned focus to the original shortcut. The screen deep link opened the named project with National Park, and Close replaced its fragment with `#studio`. The desktop rail measured 576 px at a viewport width of 1440 px. At 800 × 1100 the bottom rail measured 736 × 792 px. Reduced motion gave the open dialog a zero transition duration. Orca timed out focusing a pager reference in the first supplemental run. A fresh run targeted the current pager link in the DOM, then used native Enter and Back.

Chrome compared the archived and finished builds at 1440 × 900 and 390 × 844, first with JavaScript disabled, then with WebGL disabled and JavaScript enabled. All four comparisons matched visible text, heading order, controls, project destinations and sampled typography and sizes after accounting for the approved still-view punctuation. The scriptless page exposed all three full articles. With graphics unavailable the original Ask entry and the project’s `ProjectEvidence` article still opened in the native dialog, and keyboard focus returned to their openers. The document’s close bar and article renderer are retained for this fallback. The old selectable sheet and case-study direction are gone. The archived and finished desktop fallback both put the failure status over the centre of the Ask button. Keyboard activation worked in both.

A separate first-paint check blocked the JavaScript bundles with scripting enabled. The arrival header was visible with its role line, Besley heading and three section links. The project shortcuts and canvas were absent from view. The owned browser tab was closed, both local servers were stopped, and port 4324 was released. Raw logs, browser observations and the temporary source export remain under `%TEMP%\portfolio-r2-shell-d510e266fe8845d9b13a92e325985ff9`. Terminal command review blocked optional recursive cleanup of the export.

## Assertions and commits

- The existing shell test previously required one legacy bar for every project slot. It now requires exactly one document bar and scroller on the fallback path, and exactly one sheet host with the chosen framing on the enhanced path. It still checks one native dialog, its label and handlers, and the separate Ask contents.
- The same test invoked just the legacy Close button and expected one callback. It now invokes the fallback button and the single real Close button in each of the two sheets and expects three callbacks. New assertions pin the exact status sentences. The shell fake still supplies no passive effect hook.
- Nine added tests cover the new content, sheet layout constants, defaults and effect-only query reads, session replay, unavailable storage, reduced motion, the settlement timeout, first input, tag subscription cleanup and project paging with all three close paths. The original diagram objects compare equal to all three new content fields, including every label, caption and slot.
- `f78a4bf` moved the reviewed words and diagram data into typed content. `8023164` wired arrival, self-hosted fonts, the tag, the two sheets and the document fallback. `622575d` added the interaction and layout regressions. This report is the final documentation commit. All edits are within the assigned files and the requested report.

Camera movement and monitor framing require the camera lane at integration. The two design choices above remain with the owner. The historical browser scripts still need reconciliation with the current desktop entry and the living robot’s render behaviour.
