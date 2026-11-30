# Round 2 Studio browser checks

30 November 2026. Branch `r2-browser-checks` started at `b14f70d8a7df93eb61512eb834ce8bde939baeb7`. The runs use this checkout's production Studio, build `1fKSseQI3OV-9dz1U0vCT`, on `127.0.0.1:4332`.

Both scripts reached their final check on all three consecutive runs. Each lifecycle run passed 84 of 84 checks, including both project sheets, camera positioning and idle rendering. Each smoke run passed 38 of 46. Three page defects account for all eight failures per run. The phone loses focus on closing Ask, and several card and thread paints ignore the stylesheet palette. The coordinator owns the repair decisions.

Port 4332 returned the checkout’s 780-byte build manifest byte for byte with HTTP 200. Its SHA-256 is `319810d7af62ab52638c2a946e4b5d709f55fa3a88a047bcdf9042c28e54f9b8`.

## Reproductions for the page owners

| ID | Viewport | Smallest reproduction | Expected | Observed |
| --- | --- | --- | --- | --- |
| F1 | 390 × 844 and 320 × 844 | At the resting phone view, open **Ask about Owen’s work** by pointer or Tab and Enter. Wait until Ask frames the robot. Press Escape and let the camera return. | The dialog closes and the original full-width Ask button has keyboard focus. | The button reappears and the dialog closes. Focus ends on `document.body` with either input method. The desktop tag and robot-head pointer paths return focus to the tag. |
| C1 | 1440 × 900 | Open the robot tag, ask “What has Owen worked on at LexisNexis?”, then override the colour-valued `--holo-*` properties on `dialog [data-assistant-result]` in DevTools. Inspect a card, then expand it and repeat. | Card paints follow the palette in the collapsed, expanded and dimmed states. | Regular fills and text follow their named properties. All four cards keep their border, shadow, gradient highlight, scanline and shimmer colours. The expanded card keeps its fill, shadow and highlight. The three dimmed cards keep their border colours. |
| C2 | 1440 × 900 | In the same four-source view, change the stage palette and inspect the SVG paths and spark inside each `[data-holo-thread]`. | The colours of the core, glow, flow and spark follow the palette. | All four cores follow `--holo-core`. The glow stroke, flow stroke, spark fill and spark drop shadow keep their original colours on every rank. |

A separate Chrome touch-emulation trace at 390 × 844 narrows F1. A native touch pointer opened the phone button. On Escape, focus went from the question field to **Ask me about Owen’s work**, the tag beside the robot while it was still in shot. The tag lost focus about 280 ms later and the settled page reported `BODY`. The close handler selects a visible Ask invoker in the shell lane’s `StudioExperience.tsx`. C1 and C2 trace to literal colours in `assistant.module.css`, which the lane agreement reserves for the coordinator. [Focus restoration](../../../components/studio/StudioExperience.tsx) · [Hologram paints](../../../components/studio/assistant/assistant.module.css)

## Baseline

The checkout already had the locked dependencies installed. Native Windows ran Node 24.21.0 and npm 11.19.0. Orca 1.4.281 reported Chromium 156.0.8078.100, Electron 45.4.1 and DPR 1. The separate visibility and touch probes used Chrome 158.0.8127.38. The first `npm run build` exited 1 in the Next Google font loader at its font-file extension match. An unchanged retry exited 0 and generated 16 of 16 pages. Both original scripts then ran on an owned Orca page after a settled same-tab reload.

| Original command | Exit | Checks reached |
| --- | ---: | --- |
| `node scripts/verify-studio-assistant-browser.mjs <page> <output>` | 1 | One canvas and one dialog passed. Desktop horizontal overflow passed. The calibrated pointer missed the hidden desktop dock button. Two passed, one failed. |
| `node scripts/verify-studio-assistant-lifecycle.mjs <page> <output>` | 1 | The first check required a stationary render count. It advanced from 573 to 582 in 500 ms. Zero passed, one failed. |

## What the browser measures

- Each verifier first visits a project deep link. It enters subsequent Studio views in the same tab after installing a Three devtools observer on the Work page. Measurements wait for the root’s `data-arrival="settled"` and the attached room. This lane covers the settled experience.
- A real pointer is calibrated from two trusted moves in CSS pixels. The recorded click must be trusted, land within 2 px of the intended point and hit the exact control or canvas. The robot is picked at the projected centre of the current visor. The monitor is picked at the centre of its submitted colour draw. The tag is the mesh’s keyboard control. On a monitor opened by pointer, its project shortcut is the focus return target. The WebGL mesh has no independent DOM tab stop.
- The monitor measurement samples the actual project mesh at `WebGLRenderer.renderBufferDirect`. It keeps the submitted centre and camera orientation through cached-room frames. A DOM query supplies the rail edge. For docked rail the expectation is halfway across the exposed room and 47.5% down the canvas. For stacked rail it is the horizontal midpoint and 4% of the host height plus half the fitted monitor height. The height comes from the submitted surface’s world height, eye distance and projection scale. For screen it is 50% across and 49% down. The 2 CSS px per-axis tolerance covers CSS subpixels and the conversion from the canvas bounds to host pixels at DPR 1. A different monitor or an old lens offset moves the result much further. Closing compares the submitted quaternion to a visitor heading deliberately changed with the look control.
- At 1440 × 900 and 1024 × 768 the rail docks. The live resize through 740 × 900 crosses the stack breakpoint while the project stays open. A separate 740 × 900 visit opens the default stacked rail directly, pages in both directions and closes on a different project from the opener. [Camera contract](r2-camera-report.md) · [Layout rules](../../../lib/studio-layout.ts)
- An observer installed before submitting the real question records each card’s first transformed DOM box. Its centre and each SVG stroke’s first point are compared with a separate projection of the visor and tray mesh bounds, interpolated 84% towards the tray in viewport pixels. The allowance is 2 CSS px for DOM box rounding, SVG path rounding and frame sampling. Each card must also start at one fifth scale. The palette probe changes each colour-valued `--holo-*` property, compares resolved styles at all four ranks and restores the original inline style. [Look contract](r2-look-report.md)
- Visible idle requires advancing render counts through three consecutive windows and measurable visor motion. The offscreen phone window lasts 30 seconds, with the document visible and motion enabled. The reduced-motion window keeps the robot in view. Orca reported `visible` while switching between its embedded tabs, so the lifecycle verifier also starts a private, headless Chromium process over a pipe. It records trusted hide and show events around a native history traversal, requires a suspended controller at hide, the same persisted document and frame count on return, then a fresh draw. This measures the browser’s back/forward-cache visibility path. The private profile is removed after the process exits.
- The real source and no-match requests use the local source-only service. Pending and HTTP 429 use controlled responses. The historical canvas card counter records the scene’s retained rank frames. The glass cards, collapse/expand behaviour, launch geometry and SVG strokes are observed separately in the document. Phone evidence uses an emulated CSS viewport and native browser pointer and keyboard input on Windows.

### Measured monitor centres

These are CSS pixel coordinates from the top left of the viewport in lifecycle run 1. Each run takes 20 camera measurements. Paging changes the physical mesh under observation even when the intended screen position stays the same.

| Sheet and action | Viewport | Project | Expected centre | Submitted centre |
| --- | --- | --- | ---: | ---: |
| Docked rail opened | 1440 × 900 | Dissertation | (432, 427.5) | (432, 427.5) |
| Docked rail Next | 1440 × 900 | Copilot | (432, 427.5) | (432, 427.5) |
| Docked rail resized with Copilot open | 1024 × 768 | Copilot | (286.722, 364.8) | (286.720, 364.8) |
| Docked rail resized into the stack | 740 × 900 | Copilot | (370, 189) | (370, 189) |
| Default stacked rail opened, then Next | 740 × 900 | Dissertation, then Copilot | (370, 189) | (370, 189) |
| Screen opened, then Next | 1440 × 900 | Dissertation, then Copilot | (720, 441) | (720, 441) |
| Screen resized with Copilot open | 1024 × 768 | Copilot | (512, 376.32) | (512, 376.32) |

At the stacked size the fitted height was 306 px. The 36 px top allowance plus half that height gives 189 px. Previous wrapped to TypeForge at the same target for each layout, and Escape returned focus to the original Dissertation shortcut.

## Changed expectations

| Earlier check or setup | Round 2 check | Reason |
| --- | --- | --- |
| One canvas dataset existed and there was one native dialog. | Count the canvases as well as the dialogs. | The original label promised both counts. |
| The canvas source count was described as “rendered tray cards”. | Keep the exact count and run-ID comparisons, name the scene rank frames, and separately inspect the rendered DOM cards. | The look lane kept the rank frames with empty geometry and removed the tray’s drawable shards. |
| Both desktop opening clicks aimed at the dock’s **Ask about Owen’s work** button. | Both clicks must hit the visible robot tag at the calibrated coordinates. The phone dock must be hidden on desktop. | Ask belongs to the robot on desktop. |
| Pointer calibration used moves at (100, 100) and (200, 150). | Derive the scale from trusted moves at (20, 35) and (60, 55), require a positive scale, then verify the trusted click’s actual target and coordinates. | With this Orca host’s 2.5× input scale the second old sample was outside a phone viewport. Both new samples fit at 320 px. |
| Escape returned to an element whose text began with “Ask about Owen”. The script inspected it after changing the viewport twice. | Check the exact desktop opener immediately after Escape, then exercise pointer and Tab/Enter separately at each phone width and check the exact phone opener after the camera settles. | Opener identity and visibility depend on the current camera and layout. |
| A visible 44 px dock entry at 390 and 320 px sufficed. | Require the offscreen robot, the full available width, 44 px minimum height, both activation methods, and the switch to the tag when the closed room turns towards the robot. | The persistent dock was replaced by a conditional phone entry. |
| A settled desktop canvas had the same render count 500 ms later. | Check advancing frames and visor motion in the visible desktop room. Require zero frames with an offscreen phone robot, with reduced motion settled and through a genuine hidden-document interval. | The reviewed idle animates whenever the robot is visible and motion is enabled. |
| One stored `(1130, 310)` head coordinate and optional `--keyboard-only` diagnostics stood in for the robot opener. Keyboard Ask looked for the old dock text. | Click the drawn visor, Tab to the robot tag, activate each, and check question focus and return to the tag. | The robot moves. Its keyboard target is the robot tag. |
| Focus traces recognised only the old dock’s text. | Recognise both real Ask opener elements throughout hash navigation, project takeover and keyboard source navigation. | A transient return to the new tag must be detectable. |
| Keyboard source navigation required a card named only for LexisNexis. | Use the actual first-ranked card name including “Placement and continuing work”. Retain the precise article fragment and focus-trace checks. | All four real hits have the same title and different sections. |
| Failed assertions stopped the file. Historical `--from-no-match` and `--from-history` continuations assumed state from a prior manual run. | Fresh scenarios record individual results, continue independent flows and set a failing exit code if any assertion fails. | Each evidence run must execute the downstream checks and identify current failures. |

The request count, real response trace, passage and source identity, run IDs, keyboard card selection and dismissal, mobile card clearance and field sizing, edited draft, cancel, failure, no-match, native history and project takeover assertions are retained.

## Repeating the verification

With the production build running on port 4332, each command takes its own Orca page ID and evidence directory. `STUDIO_CHROME_BIN` can select an installed Chromium executable for the visibility check. The shared helper uses an anonymous debugging pipe. The two page runs can use separate owned tabs and each script’s three runs execute consecutively.

```powershell
$env:STUDIO_BASE = 'http://127.0.0.1:4332'
node scripts/verify-studio-assistant-browser.mjs $ownedPage $smokeEvidence
node scripts/verify-studio-assistant-lifecycle.mjs $ownedPage $lifecycleEvidence
```

The verification commits are `e4d8bdf` for the shared browser observations, `1d8807b` for Ask entry and body-tip checks, `6d1fca7` for lifecycle and sheet navigation, and `e7243e8` for the card-state palette checks. This report is the remaining tracked file. The application, assets, dependency lock and CPU test sources match the starting revision. The coordinator supplied 270/270 for the Studio matrix and 169/169 for the assistant suite on that revision.

## Production smoke runs

The three consecutive runs of `verify-studio-assistant-browser.mjs` each exited **1** with **38 passed and 8 failed out of 46**. Their ordered check names and failed conditions were identical. A, B and C below correspond to `final-browser-3`, `final-browser-4` and `final-browser-5`. The earlier numbered directories are development runs from before the expanded and dimmed palette assertions. Each accepted directory contains `smoke-checks.json`, the real response trace, input calibration, layout observations and screenshots. Console output and process exit codes sit beside the directories as `.txt` and `.exit` files under `%TEMP%\portfolio-r2-browser-cae73aa1`.

The greatest radial errors between the projected tip and a launching card were 0.248, 0.253 and 0.246 CSS px across the three runs. The corresponding maxima for thread starts were 0.712, 1.047 and 1.085 CSS px.

| # | Check | A | B | C |
| ---: | --- | --- | --- | --- |
| 1 | Studio has one canvas and one native dialog | Pass | Pass | Pass |
| 2 | Desktop has no horizontal overflow | Pass | Pass | Pass |
| 3 | Desktop offers the visible robot tag and hides the phone button | Pass | Pass | Pass |
| 4 | Trusted desktop pointer hits the visible robot tag | Pass | Pass | Pass |
| 5 | Ask opens the assistant overlay and focuses the question field | Pass | Pass | Pass |
| 6 | Ask does not add a URL or history fragment | Pass | Pass | Pass |
| 7 | Real same-origin source-only request completes | Pass | Pass | Pass |
| 8 | Glass cards, card buttons and scene rank frames have the same real count | Pass | Pass | Pass |
| 9 | Scene rank frames and glass cards use the same current run | Pass | Pass | Pass |
| 10 | Every card is labelled by its rank, title and section and holds its full passage | Pass | Pass | Pass |
| 11 | Every card first appears at the projected body tip at one fifth scale | Pass | Pass | Pass |
| 12 | Glow, core and flow of every thread start at the projected body tip | Pass | Pass | Pass |
| 13 | Every rank uses stylesheet colour properties for card accents | Fail C1 | Fail C1 | Fail C1 |
| 14 | Every rank uses stylesheet colour properties for thread glow, flow and spark | Fail C2 | Fail C2 | Fail C2 |
| 15 | Every rank takes fill from --holo-card-fill | Pass | Pass | Pass |
| 16 | Every rank takes text from --holo-text | Pass | Pass | Pass |
| 17 | Every rank takes core from --holo-core | Pass | Pass | Pass |
| 18 | Enter expands the first card in place with its passage and source link | Pass | Pass | Pass |
| 19 | The expanded passage stays inside the viewport | Pass | Pass | Pass |
| 20 | The expanded card surface follows the palette | Fail C1 | Fail C1 | Fail C1 |
| 21 | Dimmed card borders follow the palette | Fail C1 | Fail C1 | Fail C1 |
| 22 | Escape collapses the passage first, keeps Ask open and returns focus to the card | Pass | Pass | Pass |
| 23 | 390px chat is a bottom sheet within the viewport, at most 55% tall | Pass | Pass | Pass |
| 24 | 390px cards stay on screen above the sheet without overlapping | Pass | Pass | Pass |
| 25 | 390px question field is visible in the sheet and compact | Pass | Pass | Pass |
| 26 | 320px chat is a bottom sheet within the viewport, at most 55% tall | Pass | Pass | Pass |
| 27 | 320px cards stay on screen above the sheet without overlapping | Pass | Pass | Pass |
| 28 | 320px question field is visible in the sheet and compact | Pass | Pass | Pass |
| 29 | Edited long phone draft scrolls in the field and keeps the asked question and current results without submitting | Pass | Pass | Pass |
| 30 | Draft edits never submit on their own | Pass | Pass | Pass |
| 31 | Desktop Escape closes Ask and returns focus to the original robot tag | Pass | Pass | Pass |
| 32 | Closing clears rendered cards and preserves the URL | Pass | Pass | Pass |
| 33 | Second trusted pointer activation reaches the robot tag | Pass | Pass | Pass |
| 34 | Reopening retains the draft with no previous result and focuses the field | Pass | Pass | Pass |
| 35 | 390px closed Studio shows a full-width 44px Ask button with the robot out of view | Pass | Pass | Pass |
| 36 | 390px phone pointer opens Ask and focuses the question | Pass | Pass | Pass |
| 37 | 390px Escape returns to the phone pointer opener | Fail F1 | Fail F1 | Fail F1 |
| 38 | 390px phone keyboard opens Ask and focuses the question | Pass | Pass | Pass |
| 39 | 390px Escape returns to the phone keyboard opener | Fail F1 | Fail F1 | Fail F1 |
| 40 | 390px looking towards the robot replaces the dock button with its tag | Pass | Pass | Pass |
| 41 | 320px closed Studio shows a full-width 44px Ask button with the robot out of view | Pass | Pass | Pass |
| 42 | 320px phone pointer opens Ask and focuses the question | Pass | Pass | Pass |
| 43 | 320px Escape returns to the phone pointer opener | Fail F1 | Fail F1 | Fail F1 |
| 44 | 320px phone keyboard opens Ask and focuses the question | Pass | Pass | Pass |
| 45 | 320px Escape returns to the phone keyboard opener | Fail F1 | Fail F1 | Fail F1 |
| 46 | 320px looking towards the robot replaces the dock button with its tag | Pass | Pass | Pass |

## Production lifecycle runs

The three consecutive runs of `verify-studio-assistant-lifecycle.mjs` each exited **0** with **84 of 84 checks passed**. A, B and C correspond to `final-lifecycle-1`, `final-lifecycle-2` and `final-lifecycle-3`. Each directory contains its ordered `checks.json`. The sibling `.txt` and `.exit` files preserve console output and exit status.

| # | Check | A | B | C |
| ---: | --- | --- | --- | --- |
| 1 | Moving robot in the settled desktop view draws throughout three idle windows | Pass | Pass | Pass |
| 2 | Settled reduced motion keeps the visible robot still and submits zero frames | Pass | Pass | Pass |
| 3 | Out-of-view robot submits zero frames in 30 seconds on a visible phone-size page | Pass | Pass | Pass |
| 4 | Hidden document suspends drawing and resumes on return to the same visible robot | Pass | Pass | Pass |
| 5 | mesh pointer opens Ask from the robot and focuses the question | Pass | Pass | Pass |
| 6 | mesh pointer returns focus to the robot’s keyboard control on Escape | Pass | Pass | Pass |
| 7 | tag keyboard opens Ask from the robot and focuses the question | Pass | Pass | Pass |
| 8 | tag keyboard returns focus to the robot’s keyboard control on Escape | Pass | Pass | Pass |
| 9 | Keyboard Ask focuses the question field | Pass | Pass | Pass |
| 10 | Tab remains inside the native assistant dialog | Pass | Pass | Pass |
| 11 | Real source query renders four labelled glass cards and four scene cards | Pass | Pass | Pass |
| 12 | Left arrow wraps focus without selecting or submitting | Pass | Pass | Pass |
| 13 | Enter expands source four in place with its passage and keeps focus on it | Pass | Pass | Pass |
| 14 | Escape collapses the passage first, keeps Ask open and returns focus to source four | Pass | Pass | Pass |
| 15 | Submitting pending work clears every previous row and rendered card | Pass | Pass | Pass |
| 16 | Cancel aborts, puts the question back in the field and focuses it | Pass | Pass | Pass |
| 17 | Failure has one alert, no stale sources and no duplicate status text | Pass | Pass | Pass |
| 18 | Real unsupported topic presents no-match with no cards and a contact link | Pass | Pass | Pass |
| 19 | Native hash navigation closes Ask without restoring it | Pass | Pass | Pass |
| 20 | Keyboard Ask focuses the question field | Pass | Pass | Pass |
| 21 | Project takeover aborts Ask, reuses the dialog and focuses only its heading | Pass | Pass | Pass |
| 22 | Keyboard Ask focuses the question field | Pass | Pass | Pass |
| 23 | Keyboard source navigation reaches its article without an intermediate Ask return | Pass | Pass | Pass |
| 24 | docked rail shortcut receives the trusted pointer | Pass | Pass | Pass |
| 25 | docked rail shortcut shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 26 | docked rail open frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 27 | docked rail next shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 28 | docked rail next frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 29 | docked rail resize 1024x768 frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 30 | docked rail resize to stacked frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 31 | docked rail resize back to docked frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 32 | docked rail previous shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 33 | docked rail previous frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 34 | docked rail wrap to last shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 35 | docked rail wrap to last frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 36 | docked rail Escape returns focus and the original address | Pass | Pass | Pass |
| 37 | docked rail Escape restores the visitor’s own heading | Pass | Pass | Pass |
| 38 | rail monitor Close trusted pointer hits the room canvas | Pass | Pass | Pass |
| 39 | rail monitor Close shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 40 | rail monitor Close frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 41 | rail monitor Close returns focus and the original address | Pass | Pass | Pass |
| 42 | rail monitor Close restores the visitor’s own heading | Pass | Pass | Pass |
| 43 | rail monitor Back trusted pointer hits the room canvas | Pass | Pass | Pass |
| 44 | rail monitor Back shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 45 | rail monitor Back frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 46 | rail monitor Back returns focus and the original address | Pass | Pass | Pass |
| 47 | rail monitor Back restores the visitor’s own heading | Pass | Pass | Pass |
| 48 | rail direct link shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 49 | rail direct-link Close returns to #studio and its project shortcut | Pass | Pass | Pass |
| 50 | screen shortcut receives the trusted pointer | Pass | Pass | Pass |
| 51 | screen shortcut shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 52 | screen open frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 53 | screen next shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 54 | screen next frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 55 | screen resize 1024x768 frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 56 | screen previous shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 57 | screen previous frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 58 | screen wrap to last shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 59 | screen wrap to last frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 60 | screen Escape returns focus and the original address | Pass | Pass | Pass |
| 61 | screen Escape restores the visitor’s own heading | Pass | Pass | Pass |
| 62 | screen monitor Close trusted pointer hits the room canvas | Pass | Pass | Pass |
| 63 | screen monitor Close shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 64 | screen monitor Close frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 65 | screen monitor Close returns focus and the original address | Pass | Pass | Pass |
| 66 | screen monitor Close restores the visitor’s own heading | Pass | Pass | Pass |
| 67 | screen monitor Back trusted pointer hits the room canvas | Pass | Pass | Pass |
| 68 | screen monitor Back shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 69 | screen monitor Back frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 70 | screen monitor Back returns focus and the original address | Pass | Pass | Pass |
| 71 | screen monitor Back restores the visitor’s own heading | Pass | Pass | Pass |
| 72 | screen direct link shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 73 | screen direct-link Close returns to #studio and its project shortcut | Pass | Pass | Pass |
| 74 | stacked rail shortcut receives the trusted pointer | Pass | Pass | Pass |
| 75 | stacked rail shortcut shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 76 | stacked rail open frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 77 | stacked rail next shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 78 | stacked rail next frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 79 | stacked rail previous shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 80 | stacked rail previous frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 81 | stacked rail wrap to last shows the named project, focuses its heading and preserves the address | Pass | Pass | Pass |
| 82 | stacked rail wrap to last frames the selected monitor within 2 CSS pixels per axis | Pass | Pass | Pass |
| 83 | stacked rail Escape returns focus and the original address | Pass | Pass | Pass |
| 84 | stacked rail Escape restores the visitor’s own heading | Pass | Pass | Pass |

## Render observations

Counts below are changes in completed scene renders. Each visible-desktop observation covers three successive windows. Phone, reduced-motion and hidden observations also report the measured duration. The final column records the first observed increase after visibility returned.

| Run | Visible desktop, three windows | Resting phone | Reduced motion | Hidden document | After return |
| --- | --- | --- | --- | --- | ---: |
| A | 15, 21, 26 | 0 in 30.53 s | 0 in 2.85 s | 0 in 1.61 s | +2 |
| B | 19, 22, 23 | 0 in 30.83 s | 0 in 2.13 s | 0 in 1.60 s | +2 |
| C | 31, 19, 35 | 0 in 30.71 s | 0 in 2.15 s | 0 in 1.55 s | +2 |

Across 20 physical monitor samples per run, the largest error on either axis was 0.0019 CSS px in each of A, B and C. The acceptance allowance was 2 CSS px.

## Final verification

`npm run lint` exited 0 with zero ESLint warnings or errors. Next emitted its deprecation notice for the `next lint` command. `npm run typecheck` exited 0 after route-type generation and TypeScript checking. The ordered names and all three result columns in both tables were checked against the six raw JSON files. All four deliverables use LF.

Both owned Orca pages are closed. The separate Chromium probes closed their browsers. The production server started for this lane was stopped and port 4332 no longer had a listener.
