# Round 2 join

The starting revision was `8d9e4335023b854a00a13d7560224450932fe8f2` on `OwenC05/r2-join`. The baseline production build used Node 24.21.0 with written answers off. Its build ID was `us4B7Ho1mw7fX63r4md1k`.

## 1. Baseline

| Command | Exit | Result |
| --- | ---: | --- |
| `npm run typecheck` | 0 | Route type generation and TypeScript passed. |
| `npm run lint` | 0 | No ESLint warnings or errors. |
| CI Studio command below | 0 | 280 passed, 0 failed, 0 skipped. |
| `npm run test:assistant` | 0 | 240 passed, 0 failed, 0 skipped. |
| `npm run eval:assistant` | 0 | 17/17 retrieval fixtures passed. |
| `npm run build` | 0 | 15/15 pages, including lint and types. Browserslist reported the age of its data. |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 30 files, 1,737,335 bytes raw, 509,682 gzip, 433,147 Brotli. |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

Two initial shell launches exited 1 before Node could load the type checker. Windows path separators in the verification preload were being interpreted as escapes. The table records the actual run after correcting the preload path.

### Camera reference in the lifecycle verifier

The unchanged `node scripts/verify-studio-assistant-lifecycle.mjs` completed 175/178, exit 1. The desktop screen reading view returned exactly to the visitor's heading in all three failures. The verifier had recorded a frame during the 650 ms transition away from the Copilot reading pose. The docked rail had no preceding reading-sheet close. Both the URL and keyboard focus checks passed.

| Desktop action | Original reference yaw, pitch | Restored yaw, pitch | Settled reference yaw, pitch |
| --- | --- | --- | --- |
| Look right, then Escape | −27.659°, −5.355° | +6°, −6° | +6°, −6° |
| Look left, then Close | −32.115°, −5.315° | −14°, −6° | −14°, −6° |
| Look left, then Back | −32.115°, −5.315° | −14°, −6° | −14°, −6° |

Desktop home is −4° yaw and −6° pitch. A Look press changes yaw by 10°. At the coordinator's direction, commit `5fb23db` changes just the verifier. It samples the starting heading before opening the reading sheet, retains the immediate Look press after Close and waits for 120 ms of unchanged camera heading before recording either reference. The original quaternion tolerance of `1e-8` and the 850 ms close wait are intact. The unchanged production build then passed **178/178**, exit 0. The phone's stacked rail also returned to its recorded heading of −3°, −8°. No other browser script saves a post-action camera heading for a later restoration comparison. The arrival verifier intentionally samples a moving camera.

In a separate scratch copy, one inserted statement restored the home yaw and pitch when project selection cleared. The corrected verifier completed **171/178**, exit 1. All seven failures were heading restoration after Escape on docked, screen and stacked layouts, and after Close and Back on both desktop layouts. One complete mutation build and one browser run were made. Scratch preparation first exposed omitted design JSON imports and a font download without a file extension. The complete build used the imported JSON and all six original baseline font files. The original production build was never instrumented. The earlier lanes' 178/178 results do not establish their command timing. The original adapter did not record the time between closing the sheet and sampling its reference.

The two older verifiers use their original action and assertion code with the repository's Chromium command adapter. Its actions ran in one private Chrome process per verifier, over a DevTools pipe, with native pointer and keyboard input and the browser's accessibility tree. The visibility case used its own second browser. Each browser profile was created under this lane's temporary directory and removed on browser close.

`node scripts/verify-studio-assistant-browser.mjs` completed **42/46**, exit 1. After Escape the active element was `BODY` for both pointer and Tab/Enter at 390 × 844 and 320 × 844. The assertions for regular, expanded and dimmed card paints and all four thread ranks passed.

The switch-off comparison captured the live panel at 1440 × 900 and 390 × 844, empty, after returning four sources, with a passage open and after returning no matches. The browser network log recorded the method, relative path, content type and exact body of all four assistant requests.

`node scripts/verify-studio-arrival-browser.mjs` passed **90/90 navigations**, exit 0. Its default URL still ended in `/studio`. Chromium followed the redirect on all five desktop and phone rounds. The 80 named cases included ten additional reloads. The original server's build manifest matched the local file byte for byte, SHA-256 `d6c65d8505383487cdf54a15b0508878afdaeff65309a745411cb41859a19e25`.

`node scripts/verify-studio-answers-browser.mjs` and `node scripts/verify-studio-answers-browser.mjs --config` both exited 1 after the first 15-page build, with zero browser cases reached. Each failed opening `.next/server/app/studio.html`. The home page files in this checkout are `index.html` and `index.rsc`. The failure preceded stub startup.

## 2. Browser routes

The arrival verifier defaults to `/` and checks the legacy response once, without following it. The production server returned `307` with `Location` equal to `/?entry=project&next=%2Fwork`. The answer verifier navigates directly to `/` and scans the home page's prerendered HTML and RSC files alongside both `/ask` files and every static asset. Both scripts passed `node --check`. All previous secret and server-SDK assertions still apply to the same four types of prerendered artifacts.

## 3. Escape on a phone

On close, `StudioExperience.tsx` lines 365–383 now observe the room's existing robot-visibility attribute if the original phone opener is hidden behind the tag. As the full-width button reappears it takes focus, provided the visitor has kept focus on the returning control or the document body and no panel has reopened. The effect disconnects on cleanup. The browser smoke run on production build `l4kCVewdM_J5f4q0cl3it` passed **46/46**, exit 0. At both 390 × 844 and 320 × 844, both pointer and Tab/Enter ended on the original `button[aria-haspopup=dialog]` with accessible name “Ask about Owen’s work” after Escape. The desktop return remained on the tag. The experience unit suite passed 28/28. The smoke assertions, CSS and visible content were unchanged.

## 4. The displaced room

A visitor could reproduce the original 959 px displacement. At 1440 × 900, scroll to Contact, then open `/#project-copilot` in the same tab. The project dialog opened with the canvas entirely above the viewport. Its bottom was −59 px, the browser document was visible, and the canvas reported `suspended`. A trusted click on an ordinary project shortcut after scrolling down 180 px also displaced the room. Both paths now pass in the lifecycle script alongside the original hard navigation.

| Entry into the project | Original canvas top and mode | Repaired canvas top and mode |
| --- | --- | --- |
| Visible project shortcut, from the top | 0 px, on-demand | 0 px, on-demand |
| Browser Forward from the room | 0 px, on-demand | 0 px, on-demand |
| Browser Back from `/work` | 0 px, on-demand | 0 px, on-demand |
| Native fragment link from `/work` | 0 px, on-demand | 0 px, on-demand |
| Visible project shortcut after a 180 px wheel scroll | −180 px, on-demand | 0 px, on-demand |
| Same-tab project address from About | −700 px, on-demand | 0 px, on-demand |
| Same-tab project address from settled Contact | −959 px, suspended | 0 px, on-demand |
| Chrome session restore | 0 px, on-demand | 0 px, on-demand |

The `/work` check inserted a normal HTML link to the shared fragment and clicked it with the browser pointer. Session restore closed the owned browser and relaunched it with its original profile and `--restore-last-session`. The project URL and an original session-storage marker returned before the probe navigated anywhere. Measurements were taken after the modal opened and the camera settled. In `StudioExperience.tsx` the project opening now aligns the fixed body's offset to the room, leaving the original scroll position available to the lock's release function. The five new lifecycle assertions passed on the repaired build, including restoration of the 180 px scroll position on close. The 28 experience tests passed. No scene code changed.

## 5. The written answer

### 5.1. The answer leads

The visible retrieval heading and timing line give way to the answer. The existing status stays in the accessibility tree with the exact cited and retrieved counts. The panel and browser assertions now require that sentence and the clipped status position within the element order. The browser also checks the requested 16/25 px desktop and 15/23.25 px phone type. The switch-off status and its existing snapshot assertions keep their original form.

### 5.2. Source numbers

The From row gives the cited and retrieved counts and lists chips by the original card number. In the CPU fixture the reply still cites 03 before 01. The assertions now require 01, 03 on screen and verify the quote against the clicked passage ID. The browser checks count, order, focus, controls and exact highlighted text against the response.

### 5.3. Disclosure

The note now reads “Check each claim against the numbered passages.” Both former full-string assertions require the new sentence. The existing form hint retains the AI disclosure and its own exact-string assertion.

### 5.4. Phone reading position

On arrival the scrolling area aligns the first answer paragraph 10 CSS px below its top. Short answers reserve enough space below to reach that position. The phone browser assertion now measures the inset to within one CSS pixel. The desktop retains the first-line and intermediate-scroll checks. Setting `scrollTop` uses the area's existing instant scroll behavior, with no focus or live-region change.

### 5.5. Declined answers

A declined written answer retains its heading and now ends the timing line with “no answer”. The CPU assertion requires the complete updated status and the browser checks its heading and ending. Source search retains its original “not supported” label.

An enabled build exposed a TypeScript error in the phone-scroll effect cleanup. The cleanup now discards the previous CSS property value returned by the DOM API, as React requires.
