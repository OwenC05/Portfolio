# Round 2 home page and project reading view

30 November 2026 · branch `r2-home` · base `80ff39f`.

The studio now opens at `/`. A project starts beside its monitor. **Reading view** brings the open project onto the screen and **Room view** takes it back. The choice belongs to the mounted studio. The choice persists when paging or when closing a project and opening another. Reloading starts in the room.

## Routes, type and words

Git recorded `app/studio/page.tsx` → `app/(studio)/page.tsx` at 89% similarity and the corresponding layout rename at 59%. The group has no URL segment. Its layout hosts Besley and Hanken Grotesk for the studio alone. The build served six local font files over HTTP. The sheet, shell, navigation and styles keep their original module paths. Both GLBs keep their `/studio/` addresses.

The home route declares its title and description together. The title uses the profile name and role. A single `studioProfile.role` supplies “Data scientist and AI engineer” to the opening header, document view and About. The phone shade uses the specified gradient and follows the opening header. At 390 × 844 it measured 265.25 px against a 177.25 px header. After the first look control press the header shrank to 72.30 px and its shade to 160.30 px, with opacity 0.7.

| Request | Observed production response |
| --- | --- |
| `/` | 200, studio HTML, requested title and description |
| `/studio` | 307, `Location: /` |
| `/studio?x=1` | 307, `Location: /?x=1` |
| `/studio#project-copilot` | Chrome landed at `/#project-copilot` with the rail open and its heading focused |
| `/studio?x=1#project-copilot` | Chrome landed at `/?x=1#project-copilot` with the same project open |
| `/ask`, `/work`, `/writing`, `/work/copilot` | All 200. Each header has one link home, labelled “Owen Cheung”, “Home”, “Home” and “Studio”, respectively. None of the four HTML responses links to the redirect. |

A supplemental Chromium comparison rendered the archived and new static HTML and CSS at 1440 × 900 and 390 × 844. After accounting for the retired navigation item, all 16 sampled typography, colour, border, spacing and layout properties matched on all 200 corresponding elements per viewport across Ask, Work, the Copilot detail and Writing.

The temporary redirect is in `next.config.mjs`. The catalog’s “Studio project overview” now points to `/`. The retrieval fixtures contain no pin to the old address. Their 17 expected outcomes stayed intact. The same seven HTTP requests and local-font assertions were repeated on the final-commit build. Its results and manifest digest are in `final-http.json`.

## What retired

The dependency search at the base traced Navbar, Hero, Skills, ProjectsTeaser and Footer to the old `app/page.tsx`, ThemeToggle to Navbar, and `lib/site.config.ts` to that component set. Those eight files were removed. The custom global `.btn-primary`, `.btn-secondary`, `.skill-badge`, `.card`, `.prose`, `.prose p` and `.prose-lg` rules only styled that page. Remaining cards use CSS modules. The retired components contained their own SVGs and used no separate image asset. The favicon and both studio models stay.

Tailwind, its configuration and PostCSS integration remain. `app/globals.css` retains the three Tailwind directives, border sizing, body reset and smooth/reduced-motion document scrolling. `app/layout.tsx` retains its existing body utility classes and site defaults. The old theme helpers in `lib/utils.ts` lost their only importing component. That file also exports `cn` and lies outside the edit list. Cleanup of those helpers and stale byte-preservation paths in `.gitattributes` can be considered separately.

## Sheet behaviour

The control precedes Previous, Next and Close in the same dialog. Its name matches its visible label. Narrow layouts retain that name with an icon alone. All four controls fit on a single line at 390 and 320 px in each view. The count reads “2 of 3” visually at both widths and retains “Project 2 of 3” for assistive technology. Close keeps its text at 390 px and reduces to the named cross at 320 px. The toggle measured 131 × 44 px at 1440 and 44 × 44 px at the three narrower checked widths, with Hanken Grotesk at 14.72 px, weight 600 and the pager’s ink.

The sheet fades its reading area out for 120 ms, changes the framing through the existing scene prop, restores the nearest heading in the new scroll pane and fades in for 180 ms. At the top, all panes start at zero. Reduced motion changes the framing immediately. The button retains its DOM identity and focus. A single polite status stays mounted and announces each completed change once. Closing or paging disposes any old sheet animation.

## Verification

Native Windows, Node 24.21.0, npm 11.19.0. All production HTTP and browser measurements used `127.0.0.1:4336`. Generation was off. The tests use local source retrieval.

| Command | Baseline at `80ff39f` | Finished branch |
| --- | --- | --- |
| `npm run typecheck` | Exit 0, zero diagnostics | Exit 0, zero diagnostics |
| `npm run lint` | Exit 0, zero ESLint warnings or errors | Exit 0, zero ESLint warnings or errors |
| Studio CPU command below | Exit 0, 274/274 | Exit 0, 274/274 |
| `npm run test:assistant` | Exit 0, 171/171 | Exit 0, 174/174 |
| `npm run eval:assistant` | Exit 0, 17/17, recall@4 1.0 | Exit 0, 17/17, recall@4 1.0 |
| `npm run build -- --no-lint` | Exit 0, 16/16 pages | Exit 0, 15/15 pages. The old home page retired and the redirect requires no page. |
| `node .github/scripts/measure-studio-js-budget.mjs` | Exit 0, 31 files | Exit 0, 30 files |
| All-route JS, raw / gzip / Brotli | 1,734,999 / 509,030 / 432,540 bytes | 1,732 / 508 / 432 kB (rounded) |

The browser build measured 1,731,870 raw, 507,901 gzip and 431,550 Brotli bytes. A repeat at `3ca58a3` measured 1,731,870 / 507,901 / 431,552 bytes. Only the generated webpack runtime differed in content between those builds. The exact final-commit totals and all 30 per-file sizes and hashes are in `final-matrix.json` and `tip-budget.txt`, respectively.

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The seven selected CPU cases failed on the old implementation and passed together on the new one. A separate VM run substituted one source fragment per case, checked that the target test ran once and checked the resulting assertion message. All **19/19** mutations failed at their intended assertion. They covered both names, both framing directions, close/reopen, previous, next, fresh state, direct state, each retired query option, a stray typography attribute, both role displays, all four navigation pages and the catalog destination.

The source scan covered `app`, `components`, `lib`, `scripts` and `tests`. It found zero instances of the removed family, font variable, typography prop or attribute, or retired query-string syntax. The negative URL test builds its input with `URLSearchParams`. The existing framing attribute and native HTML input/button types remain in use.

### Production browser runs

Raw logs, per-assertion JSON, command exits, the private Chromium transport and the mutation fixture are in `%TEMP%\portfolio-r2-home-85b9d860`. The browser build was `3zHNAuTp_Gyhn-mCBsxtU`. Its served build manifest matched the checkout byte for byte, SHA-256 `d6c65d8505383487cdf54a15b0508878afdaeff65309a745411cb41859a19e25`. Chrome used private profiles under the temporary directory and native pointer/key input through the DevTools pipe. The transport used the repository’s Windows Chromium command adapter for Orca’s browser commands. The lifecycle script’s separate visibility probe used its own Chrome process and a real back/forward-cache traversal.

On the untouched production build `FaMUUWg0ijPTodbAcm_-4`, smoke finished **38/46**, exit 1. The unmodified lifecycle verifier passed its first **47** assertions, then exited 1 in its instrumented direct-link setup. Next’s client navigation scrolled towards the SSR fragment. The body scroll lock fixed the room at −959 px and Chrome suspended the offscreen canvas. Two actual address-bar navigations to project fragments on the same build settled with the canvas at zero. These are measurements on this checkout. The older 84/84 run was on `b14f70d`.

An initial temporary transport inherited its preload in child threads and launched additional private Chrome processes. The affected baseline attempt produced 43 lifecycle passes and three named failures before its abort, and a 42/46 smoke result. A smoke retry was interrupted after 31 passes and four named failures. The driver now excludes inherited launcher arguments. Its extra processes were stopped by exact lane-owned profile path, and the subsequent clean baseline and acceptance series use one primary browser per verifier. A focused draft of the new verifier also exposed a misspelt accessibility snapshot reference, with 18 passes and three interrupted scenarios. After correction all **70/70** focused sheet checks passed. Those preliminary logs are retained separately. Automatic approval review blocked bulk removal of 1,070 obsolete temporary Chrome profile directories, reporting “blocked by policy”. Together they contain about 5.92 GiB under `base-life-1`, `base-smoke-1` and `base-repeat-smoke-1` in the evidence directory. The profiles are separate from the review PNGs.

| Run | Lifecycle | Camera samples | Largest per-axis error | Smoke |
| --- | --- | --- | --- | --- |
| 1 | 178/178, exit 0 | 40 | 0.00656 CSS px | 38/46, eight known failures, exit 1 |
| 2 | 178/178, exit 0 | 40 | 0.00656 CSS px | 38/46, eight known failures, exit 1 |
| 3 | 178/178, exit 0 | 40 | 0.00656 CSS px | 38/46, eight known failures, exit 1 |

The three lifecycle runs used the same ordered assertions. The camera limit was 2 CSS px per axis in each sample. Every lifecycle run exercised trusted pointer and keyboard activation, focus, reading position, status updates, both transition durations, reduced motion, visit persistence and responsive controls. Per-run results are in `accept-life-N/checks.json` and `accept-smoke-N/smoke-checks.json`. The seven PNG hashes are in `acceptance-summary.json`.

The eight smoke failures are the same ordered assertions in all three runs and in the clean baseline. F1 accounts for four Escape-focus assertions, one per input method at each phone width. C1 accounts for regular card accents, expanded card surface and dimmed card borders. C2 accounts for thread glow, flow and spark. The script waits until the robot is in shot before pressing Escape. The project’s camera, focus, history, source and colour assertions retain their original thresholds.

The seven review PNGs are in **`%TEMP%\portfolio-r2-home-85b9d860\stills`**. The desktop files are `rail-1440x900.png`, `rail-1024x768.png` and `reading-1440x900.png`. The phone files are `rail-390x844.png`, `reading-390x844.png`, `rail-320x844.png` and `opening-390x844.png`. Each PNG’s dimensions were checked against the filename.

## Shared lines and assertion changes

Line numbers below refer to the base unless a finished line is identified.

- `StudioExperience.tsx` changed its shell import at 16, removed the old defaults at 44–45, reduced the two hooks at 118–119 to a visit-local rail preference, removed the address reads at 203–205 and the typography prop at 598. Finished lines 634–635 pass the change callback and motion preference to the project sheet. The scene continues to receive its existing framing prop.
- `app/studio/studio-room.module.css` lost the alternate typography block at 19–25. Only the declared phone shade values at 455, 458–459 changed. The route page changed its stylesheet import and metadata. Git recognised the move. The shell removed the typography prop/attribute and reads the shared role.
- In `studio-experience.test.cjs`, the harness at 43, 240, 256, 425, 434, 440 and 487 removes query-read phase bookkeeping, records rendered data keys and commits the sheet’s layout effect. The old case at 594–625 expected mount-time parsing and specific switch values. Its replacement checks first paint, fresh and direct-entry defaults, absence of typography state and zero reads of those options. The added button case checks actual control names, both scene and sheet props, close/reopen and remount. The existing paging case at 724–765 now reaches the screen with the button, retains the same history/focus/open-count assertions and finds Close by name. Addresses at 680, 896 and 1117 moved to the new route.
- In `studio-panel.test.cjs`, the shell fixture loses its obsolete type prop at 987. The old one-button/first-child assertion at 1048–1051 becomes a two-button ordered-name check with visible label and Close callback checks for both views. The old `studioRole` literal at 1110 is replaced by the shared role. Finished lines 1121–1146 render both header variants and About, scan every route page for old links and check the catalog link.
- In the lifecycle verifier, screen preference setup uses a trusted press and a Close. The old direct-screen URL case now checks the fresh rail first and switches before closing. The same-document observer entry suppresses Next’s own hash scroll. A separate full document navigation checks the genuine fragment, focused heading, rail and room position. The native visibility probe closes by accessible name because the first button is now the view toggle. The smoke script checks the new root URL as part of its original canvas assertion. The colour probes are intact.

## Handoff

`7307afe` moved the home and retired the template. `bf9d386` added the reading control and CPU regressions. `8cf2aea` extended the production scripts and `db5038e` corrected their accessibility-tree lookup. The documentation commit carries this report. The full matrix was repeated on that documentation commit. `final-matrix.json` in the evidence directory records its Git ID and command results.

The join lane owns F1 and the arrival verifier’s route update. At this base, change the URL at `scripts/verify-studio-arrival-browser.mjs:12` to `http://127.0.0.1:4331/` and update the route in the opening comment. Its project mode already appends `#project-copilot`. The Claude answers lane owns C1 and C2. The owner’s review of the metadata drafts, button wording and stills remains open.
