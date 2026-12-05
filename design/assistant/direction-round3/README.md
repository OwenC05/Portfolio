# Studio direction, round 3

On 3 December 2026 the owner asked for "an artifact preview for 1, 2 and 3. regarding the screens, i think the 4th screen should show up to date information about my dissertation and research." The coordinator built that preview over the room as `feature/studio-round2` draws it at 6bcfb64. It is a private artifact, and its source is `preview/` here. Open `preview/index.html` in Chrome to see it; the fonts come from Google Fonts.

The three directions previewed:

1. **Inspect mode.** One switch turns the room into a warm line drawing of how it is built. Notes are pinned to the robot, the screens and the room, and every answer can show how it was made.
2. **Screens that run.** Each screen plays a short loop of its project. The raised fourth screen shows the dissertation and research, and stays current.
3. **The ten-second read.** Three short lines under the role say where the owner works and studies.

## What the owner decided, 3 December 2026

His answer, in his words:

> "10 second read is good, inspect mode also looks great, there should be instructions to lead interested users to go to inspect mode to see what is on the screen. it shouldnt name the model. 5 yes. it should go to some sort of blog page perhaps. monitor bezels need to be thinner. cv button can be added later. screens that run is amazing i like the designs"

What that settles:

- **The ten-second read** is built as previewed, without the CV button. The button comes later.
- **Screens that run** is built as previewed: the four loops, their timing and their words.
- **The raised screen opens a page.** He answered yes to question 5, "whether the top screen opens a research page when clicked". The page is the writing page, `/writing`, the site's blog. Its new design waits for him.
- **Inspect mode** is built. Visitors are told how to reach it, to see what is on the screens. It never names the model that writes Ask's answers, or its maker.
- **The monitor bezels are thinner.** The coordinator rendered the change on 6bcfb64. `bezel-compare.jpg` (desktop) and `bezel-compare-phone.jpg` (phone) show before above or left, after below or right. The figures are under "Thinner bezels" below.

## What the owner decided, 4 December 2026

His answer to the board, versions 2 and 3, in his words:

> "the corners of the monitors shouldnt be that curved, yes wording is right. the traces look right. regarding the research, lets do a pass exploring the dissertation directory to find out more about what we should put on there"

What that settles:

- **The way into inspect mode** is built as version 2 showed it, with its words: "What's on the screens?" and **Inspect the studio**. See "The way into inspect mode" below. Lane `r3-inspect` builds it with inspect mode itself.
- **The answer trace** is built as version 3 showed it. See "The answer trace" below. Lane `r3-trace`.
- **The monitor corners are squarer.** See "Squarer monitor corners" below. Lane `r3-corners`.
- **What the research screen says** comes from a pass over his dissertation folder, which he asked the coordinator to make. Nothing from that folder reaches the site, these notes or the board until he picks the lines.

## What the owner decided, 5 December 2026

After a fuller pass over the folder, the coordinator put six questions to him. His answer, in his words:

> "all dates leave out 4 dec. No supervisor name, yes, yes, yes"

What that settles:

- **The research log starts with three lines**, newest first. No line or date on the site mentions 4 December.
  - 1 Dec 2026: "Research question accepted. First a HotpotQA baseline, then the paraphrases."
  - 12 Nov 2026: "Qwen running on a university GPU, answering 20 test questions with and without retrieval."
  - 5 Nov 2026: "Chose my topic: what paraphrases of one source do to a RAG system's evidence and answers."
- **No supervisor is named** anywhere on the site.
- **Research gets a page of its own, `/research`.** The raised screen opens it instead of `/writing`.
- **The practice run's figures appear, labelled as a practice set.**
  - With retrieval, 11 of 16 answerable questions had every fact they needed, against 1 of 16 without.
  - Of 43 citations, 8 supported their claim.
- **The page lists the papers the work builds on**, grouped by theme.

## What the owner approved, 5 December 2026, later

The coordinator showed him the `/research` mock in the browser. Alongside it went the raised screen's four cards and the change to Ask's dissertation source. His answer, in his words:

> "all approved, maybe add the notes i wrote on each research paper so people can see my analysis of them and how i approach it"

What that settles:

- **The page as mocked:**
  - the title, and the research question quoted word for word;
  - the explanation and the figure of the prediction;
  - the plan, with its two stages and what gets measured;
  - progress, with what comes next;
  - the practice run;
  - the papers by theme;
  - the scoring panel, which reuses the published account.
- **The raised screen's four cards:** Latest, with the three log lines; The question; The plan; The practice run. The screen opens `/research`.
- **Ask's dissertation source matches the page.** The question and the plan are added. The practice-run sections keep their ids. `/work/dissertation` sends visitors to `/research`.
- **His reading notes join the page.**
  - Sixteen of the 23 papers have a note he wrote.
  - Each noted paper gets a "My notes" toggle that shows the note's opening question, and the note opens beneath it.
  - The list becomes one column, so a note reads comfortably.
  - One line above the list says how he reads, taken from the notes' shared shape: what the paper asks, how it was tested, what the evidence supports, and what it means for his study.
  - The notes appear as he wrote them. The coordinator copies them into the lane's brief, so no worker reads his folder.
  - By the coordinator's default, which he can change, the notes stay outside Ask's sources, like the reading list.

## Still open

- **The current role's title.** The preview's line, "AI engineer at LexisNexis Risk Solutions", follows his CV, and he approved the preview. The site's sources say "AI engineering contractor". The line stands unless he says otherwise.
- **Spelling in the reading notes.** They are copied as written, typos included. He chooses one of three:
  - publish them as written;
  - the coordinator fixes spelling and capitals only, with no other change;
  - he fixes them himself first.

## Thinner bezels

These are the figures the coordinator rendered, in `monitor()` in `components/studio/scene/build-studio.ts`:

- **Housing:** `[width + 0.06, height + 0.06, 0.1]`, down from `+ 0.13`. That leaves 0.03 of black on every side.
- **Metal strip** under each screen: removed.
- **Selection border plane:** `[width + 0.022, height + 0.022]`, down from `+ 0.055`. That leaves 0.011 of bronze on every side.
- **Hinge block:** at `y = -height / 2 - 0.095`, up from `- 0.13`.
- **Cable:** starts at `-height / 2 - 0.03`, up from `- 0.05`.
- **Unchanged:** the screens themselves, their place and their textures. The screen corners on the page are identical to the pixel.

## The answer trace

The coordinator mocked this on the live room on 3 December and showed it on the board, version 3. The owner approved it on 4 December: "the traces look right". The board's images are in `board/`: `trace-desk.webp` (1440 by 900, open), `trace-closed.webp` (the link, closed) and `trace-phone.webp` (390 by 844, open, the panel raised). The mock's markup and CSS are in `board/trace-mock.mjs`, for reference only.

- **Where it sits.** Under each answer, below the passage numbers and the line "Check each claim against the numbered passages.", one link: **How this answer was made**.
  - It is a disclosure button, with `aria-expanded`.
  - It opens the trace in the same panel, under the answer, and the panel scrolls to it.
- **What it says.** Three numbered steps, then a footnote:
  1. **Searched the 7 published sources.** "Found 4 passages in 1 ms, ranked by how closely they match the question." One row per passage gives its number, its heading and its score.
     - The numbers match the cards beside the panel.
     - Cited numbers are filled, like the passage chips; uncited ones are outlined.
  2. **Given only those passages.** "An AI model wrote the answer from them in 1.25 s."
  3. **Checked every quote.** "All 3 quotes are word for word from the passage they cite. Open a numbered passage to see its quote marked."
  - **The footnote: Ask's record.** "25 test questions on 1 December: 20 answered, 5 declined before any model call, none failed the checks. All 36 quotes exact."
  - Each figure in the steps comes from the run itself: the catalog's source count, the retrieval event's hits and time, the answer's citations, and the time to the done event.
  - The footnote comes from a committed record of the live test, with its date.
- **On a phone.** While the trace is open, the panel rises to just under the source cards, through the holo layout's `--chat-y` and `--chat-max-h`. It settles back when the trace closes.
  - The panel holds still while it is open. The cards keep floating above it, and the panel sits 10 px below the lowest point any card reaches as it floats. Text that someone is reading never moves. (Added 5 December, after `r3-trace` made the panel follow the cards; `r3-trace2` builds it.)
  - While the trace is open, the cards keep the places they take around the robot's still pose. They still float and follow the robot's bob, but a turn of its head no longer moves a card to another row or changes a card's width. This applies only on phones and only while the trace is open. (Decided 5 December, when `r3-trace2` found that a head turn moved passage 03 down a row, which left the panel no room to rise.)
- **The reading view.** `/ask` gets the same link under each answer.
- **The model is never named.** The server already sends only "an AI model" as the writer, and the trace must never show anything else.
- **Wording changed from the preview.** The trace claims only what the site checks:
  - "Given only those passages" replaces "Wrote from those passages only", because the site checks the quotes, not every sentence;
  - "none failed the checks" replaces "none refused".
- **Ask's record in code.** The footnote and inspect mode's note on Ask read one module, `lib/assistant/ask-record.ts`, whose figures come from "The push and the second live test, 1 December" in `../direction-round2/README.md`. Both `r3-trace` and `r3-inspect` create it with the same bytes, given in their briefs, so the two branches join cleanly.

## The way into inspect mode

The owner approved this on 4 December: "yes wording is right". The board's images are in `board/`: `way-desk.webp` (1440 by 900, after the arrival), `way-bar.webp` (the one glow), `way-leave.webp` (inside inspect mode) and `way-phone.webp` (390 by 844). The mock's markup and CSS are in `board/way-in-mock.mjs`, for reference only.

- **During the arrival** the middle of the bottom bar says "Drag to look around", as it does now.
- **Once the room settles**, the same place asks "What's on the screens?" beside a button, **Inspect the studio**, with the mock's viewfinder icon.
- **The button glows once**, when it first appears, and never again in that visit. With reduced motion it does not glow.
- **Inside inspect mode** the same button, in the same place, reads **Leave inspect mode**, filled in dark amber, so the way out is where the way in was. Escape also leaves.
- **On a phone** it sits just above the Ask button.
- **On narrower windows** the question drops and the button stays. At 1440 by 900 the pair is about 334 px wide; at 1280 by 720 the question must already drop, because it would crowd the bar's other contents.
- The mock's values, the reference for the build:
  - the pair: `gap: 14px`, `min-height: 44px`;
  - the question: `0.92rem`, weight 500, the bar's colour, `text-shadow: 0 1px 12px rgba(0, 0, 0, 0.7)`;
  - the button: `height: 36px`, `padding: 0 15px 0 12px`, fully rounded, `1px solid rgba(246, 236, 217, 0.3)` on `rgba(14, 11, 9, 0.62)` with a 6 px backdrop blur, `#f6ecd9` text at `0.875rem`, weight 600, and a 16 px icon stroked `#ffc88a` at 1.5;
  - the glow: `box-shadow: 0 0 0 5px rgba(255, 185, 104, 0.16), 0 0 18px rgba(255, 170, 80, 0.22)` with the border at `rgba(255, 200, 138, 0.62)`, fading out;
  - leaving: the border at `rgba(255, 185, 104, 0.62)` on `rgb(33, 23, 13)`, text `#ffe7c4`;
  - under 700 px wide: `gap: 10px`, the question at `0.875rem`, the button 34 px high with `padding: 0 13px 0 11px`.

## Notes in inspect mode

The coordinator settled these rules on 5 December, after reviewing the `r3-inspect` stills. Inspect mode exists to show the screens' blueprints, so the screens come first.

- **No note covers a screen.** A note never covers any part of a screen face, its title or its rows.
  - If a note cannot sit clear of every face at some window size, it folds to its heading. The Projects note and the build block already fold this way on short phones.
  - A visitor who opens a folded note may let it cover a face.
  - Seen in the stills:
    - At 1280 by 720 and 1024 by 768, the build block covers the Application Copilot screen's title, and at 1024 by 768 the raised screen's left edge as well.
    - At 844 by 390 it covers the top of the left screen.
- **A tag always shows what it names.** No note, tag or button covers a tag's pin, its leader or the object it names.
  - If that cannot hold at some size, the tag is left out at that size. It stays in the page for screen readers.
  - Seen at 1024 by 768: the Ask and One beat notes cover the mug, so SPECIALTY COFFEE sits on the notebook instead.
- **Folded headings stay on one line.** If two folded notes do not fit side by side, they stack. At 320 by 568, "How this studio is built" wraps "built" onto a line of its own.
- **In windows too small for any of that, the notes fold into one.** This covers windows such as 320 by 400, 320 by 360 and 480 by 270, where folding the build block and Projects still leaves no room.
  - A single folded heading, **Notes**, styled like the others, sits clear of the screens and the way-out button.
  - Opened, it shows every note in reading order in one scrollable view, without leaders. It may cover the screens while open.
  - The tags are left out at those sizes and stay in the page for screen readers.
  - Escape still leaves inspect mode.
  - Every window that fits the full layout keeps it. (Decided 5 December, when `r3-inspect2` found these sizes.)
- **Unchanged.** Notes never cover each other, the robot's face or the way-in button, as `r3-inspect` built and measured.

## Squarer monitor corners

The owner, 4 December: "the corners of the monitors shouldnt be that curved". `board/bezel-desk.jpg` shows the corners he saw, below the line.

- **Why they curve.** `monitor()` in `components/studio/scene/build-studio.ts` builds each housing by scaling the shared unit `RoundedBoxGeometry(1, 1, 1, 2, 0.07)` from `scene/resources.ts` to `[width + 0.06, height + 0.06, 0.1]`. The radius scales with each axis:
  - the centre screen's housing, 1.94 by 1.12, has front corners of 0.136 by 0.078 world units, more than four times the 0.03 of black around the screen;
  - the side screens' housings have 0.06 by 0.098, so every housing curves differently;
  - at the centre screen's corners the bronze border plane reaches past the housing's curve.
- **Wanted.** Every monitor housing, the raised screen's included, gets round corners of one true radius, the same in width and height and the same on every monitor whatever its size. The lane starts at 0.014 world units and the coordinator picks the final radius from close-ups. The depth edges round by no more than that.
- **Unchanged:** the housings' size, place, material and shadows; the screens, their textures and the bronze border planes; hinges, feet, posts and cables; and every other object that uses the shared rounded box.

## Lanes

Each lane is one Codex worker in its own worktree and branch, cut from `feature/studio-round3`. A lane edits only what it owns.

| Lane | Builds | Owns |
| --- | --- | --- |
| `r3-read` | The ten-second read | `RoomHeader` in `app/studio/StudioShell.tsx`; the hero rules in `app/studio/studio-room.module.css`; the hero fields of `studioProfile` in `lib/studio-content.ts`; the hero assertions in `tests/assistant/studio-panel.test.cjs`; a new `tests/assistant/studio-read.test.cjs`; a new `scripts/verify-studio-read.mjs` |
| `r3-screens` | The loops, the raised screen's link, thin bezels and the research log's data | `components/studio/scene/textures.ts`; `monitor()` in `scene/build-studio.ts`; new files under `scene/screens/`; the parts of `scene/controller.ts` that draw, refresh and pick screens; `scene/verify-controller.mjs`; the scene part of `lib/studio-contract.ts`; the selection handling in `components/studio/StudioExperience.tsx` and `StudioScene.tsx`; a new `lib/knowledge/research-log.ts`; tests and verifiers for these |
| `r3-inspect` | Inspect mode and the way into it, from 4 December | New files under `components/studio/inspect/` and `components/studio/scene/inspect/`; the middle of the bottom bar; the inspect state in `StudioExperience.tsx` and `StudioScene.tsx`; the smallest hooks it needs in `scene/controller.ts`, `scene/render/pipeline.ts` and `scene/render/look.ts`; blueprint faces as new files under `scene/screens/`; `lib/assistant/ask-record.ts`, shared; a new `tests/assistant/studio-inspect.test.cjs` and `scripts/verify-studio-inspect.mjs` |
| `r3-trace` | "How this answer was made", from 4 December | The answer block and its CSS in `components/studio/assistant/`; the phone rise in `assistant/holo/`; the answer view in `components/assistant/AssistantWorkbench.tsx` and its CSS; `lib/assistant/ask-record.ts`, shared; a new `tests/assistant/answer-trace.test.cjs` and `scripts/verify-answer-trace.mjs` |
| `r3-corners` | Squarer monitor corners, from 4 December | The housing in `monitor()`; a helper in `scene/resources.ts` if needed; the tests that pin the housing |
| `r3-trace2` | The phone panel holds still with the trace open, from 5 December | The trace placement in `components/studio/assistant/holo/stage.ts` and its rules in `components/studio/assistant/assistant.module.css`; `scripts/verify-answer-trace.mjs`; `tests/assistant/answer-trace.test.cjs` |
| `r3-inspect2` | Notes that never cover a screen or hide a tag's object, from 5 December | `components/studio/inspect/placement.ts`, `InspectNotes.tsx` and `inspect.module.css`; `scripts/verify-studio-inspect.mjs`; `tests/assistant/studio-inspect.test.cjs` |
| `r3-join` (after `r3-trace2` and `r3-inspect2`) | Every check on the joined branch, and a fresh SCRIPT and PASSING record | `components/studio/inspect/verified-record.ts`, through `scripts/refresh-studio-inspect-record.mjs` |
| `r3-research` (after `r3-join`) | The research page, `/research`, with his reading notes; the raised screen's cards and link; the research log; Ask's dissertation source and the redirect from `/work/dissertation` | Set in its brief. It refreshes the PASSING record at the end. |

`r3-read` and `r3-screens` both touch files that sit beside each other: `StudioShell.tsx` and `StudioExperience.tsx`. Neither edits the other's part. If you need a change in a file you do not own, ask the coordinator.

`r3-inspect`, `r3-trace` and `r3-corners` run at the same time, from the same base. `r3-inspect` stays out of `monitor()` and out of the answer panels; `r3-trace` stays out of the scene and the shell; `r3-corners` touches only the housings.

## Rules for every lane

These are round 2's "Rules for every lane", in `../direction-round2/README.md`, with these changes:

- **Branches.** Your base branch is `feature/studio-round3`. Leave it, `feature/studio-round2`, `main` and every other branch alone.
- **The design is in the preview.** The screens' words, colours, sizes and timings are in `preview/index.html`:
  - the CSS rules from `/* Screens, in texture pixels */` through `/* Right screen: TypeForge */`;
  - the `BUILD` object under `/* Screen builders ... */`, which builds each loop and times it in seconds;
  - the clock under `/* Animation: one clock for every screen, paused when nothing is in view. */`.

  Match them. Where the canvas cannot match the HTML exactly, ask the coordinator before you choose.
- **Facts about the owner** come only from `lib/knowledge/catalog.ts`, or from this README where it quotes him.
- **Do not name the model.** The preview asked whether inspect mode should name the model that writes Ask's answers, and he said no. Never name that model or its maker anywhere a visitor can see it: the site keeps saying "an AI model". The models in his own research, such as Qwen on the dissertation screens, are facts of his work and stay.
- **No CV.** Add no CV button or link.
- **No live model.** You call no model and need no key. The stub serves any answers your checks need.

## What every lane reports

The same as round 2, in `r3-<lane>-report.md` beside this README. Also report:

- the frame cost you measured before and after;
- screenshots of what changed, at each size your task names.

## Joined

### `r3-read` merged, 3 December

`r3-read` built the ten-second read at 5a7227b, and the coordinator merged it as 58d2927. Its report is `r3-read-report.md`.

- **Checks.** 280 studio tests and 289 assistant tests pass, with typecheck, lint and the build.
- **Desktop.** The browser verifier passes at all six desktop sizes.
- **Phones.** At all four phone sizes the rows end 0 to 6.55 px above the raised screen, short of the 12 px asked. The approved preview had the same overlap. At 360 × 800 the Study row covers the raised screen's heading, which will carry the research loop.
- **The coordinator's decision.** On phones the room header hides the role line, as it already hides the lede.
  - "Now" and "Before" already say what the role says, in more detail.
  - The rows rise by about 26 px.
  - Desktop and the document view keep the role.
  - The owner can reverse this.
  - `r3-read2` builds it.

### `r3-read2` merged, 3 December

`r3-read2` hid the role line on phones, and the coordinator merged it as 1170687.

- **Phones.** The rows begin under the name. All ten sizes now clear the raised screen by at least 12 px:

  | Size | Clearance |
  | --- | --- |
  | 360 × 800 | 16.61 px |
  | 390 × 844 | 23.39 px |
  | 414 × 896 | 31.40 px |
  | 430 × 932 | 36.94 px |

- **Checks.** 280 studio and 291 assistant tests pass, with retrieval, typecheck, lint, the build and the script budget.
- **Still open, from before round 3.** At 360 × 800 the name "Owen Cheung" runs into "Work". The next lane that touches the header fixes it.

### `r3-screens` merged, 3 December

`r3-screens` built screens that run, the thinner bezels and the raised screen's link at c2274a2. The coordinator merged it as f41b2b1. Its report is `r3-screens-report.md`.

**The screens**
- The four loops match the approved preview in words, wrapping, positions and timing. The only difference left is rasterisation: a mean of 1.44 to 1.97 RGB levels, and 97.42 to 99.48% of pixels within 16. The coordinator compared all four pairs.
- The raised screen opens `/writing`. Keyboard and screen-reader users reach the same page through the footer's existing Writing link.
- The research log ships empty.

**Rendering and frame cost**
- Only the four screen faces join the robot's live layer. They repaint changed rectangles at most 30 times a second, and the cached room is never redrawn for a screen.
- Reduced motion returns the still faces to the room cache.
- Measured on integrated Intel graphics:

  | View | GPU time per frame, before | After |
  | --- | --- | --- |
  | Desktop | 4.71 ms | 7.90 ms |
  | Phone, looking right | 3.96 ms | 5.74 ms |

  Nothing missed a frame.
- Before this lane the idle phone home view drew nothing. It now draws about 17 frames a second while a loop changes.
- Nobody has timed the screens on a real phone yet.

**Checks.** 282 studio and 293 assistant tests pass, with retrieval, typecheck, lint, the build, the script budget and 42 browser checks.

### The three lanes together, 3 December

The coordinator ran CI's checks on the branch at 13626b3, with all three lanes merged, in a clean copy:

- 282 studio tests and 298 assistant tests pass. The second figure is the lanes' additions summed: 286 at the base, plus 3, 2 and 7.
- The retrieval fixtures, typecheck, lint and the build pass.
- The studio's static scripts measure 445,548 bytes with Brotli, within the budget.

### `r3-head` merged, 3 December

`r3-head` fitted the room header to small phones at fcc1d17, and the coordinator merged it as c4c35d2. Its record is the last section of `r3-read-report.md`.

- **The name and the links.** They now size themselves from the space the header has, through `container-type: inline-size` on the compact `.top`.
  - Every width from 320 px of available space up keeps at least 12 px between the name and "Work". The minimum across two 111-width sweeps is 12.11 px.
  - At 360 × 800 the gap went from 1.28 px to 12.13 px.
  - At 320 px the name is 1.2375rem, the links' type 13 px and their side padding 0.3125rem.
  - Below 320 px of available space, as in a 320 px desktop window with a scrollbar, the gap is 4.88 px with no overlap.
- **The rows give way on small phones.** This is the coordinator's decision, and the owner can reverse it. Before goes first, then Study, and Now always shows.

  | Size | Rows shown |
  | --- | --- |
  | 320 × 568 | Now |
  | 320 × 844 | Now and Study, with Study wrapped under its text |
  | 375 × 667 | Now and Study |
  | The four tall phones | All three |
  | Short landscape (667 × 375 and 844 × 390) | None: the name and the links alone |

  The document fallback keeps its header without the rows.
- **The header depends on the camera.** The compact rules encode where the resting camera puts the raised screen: 15.4007% of the room height in portrait, and its corner position in short landscape.
  - If the camera's resting framing or the raised monitor ever moves, re-run `scripts/verify-studio-read.mjs`. CI does not run it.
  - Browsers without container style queries show all three rows, as before this lane.
- **Checks.** 282 studio and 300 assistant tests pass, with retrieval, typecheck, lint, the build, the script budget and 64 browser checks. The merged tree differs from the lane's tested tree only in this README.
- **Left for the next change to the header.** At 320 × 844 the wrapped Study row ends with the single word "year" on its second line. `text-wrap: pretty` would even out the two lines.

### `r3-corners` merged, 5 December

Merged locally as 83f03d3, from the lane's code and test commits c5a9f52 and b4a0b43. The report is `r3-corners-report.md`.

- **The radius.** The coordinator chose 0.014 world units from close-ups at 0.008, 0.014 and 0.020 (`r3-corners/corner-comparison.webp`). Every housing is built at its final size with that one radius, so all four monitors curve alike.
  - The centre screen's corners went from 0.136 by 0.078 to 0.014.
  - Rays through all sixteen bronze corners and sixteen screen corners hit the housing.
- **The draw stays one.** The four housings join the hinges and feet in the existing black draw as one static mesh, built when the room is built.
  - The room's draw calls are unchanged: 129 on desktop and 109 on a phone.
  - The batch keeps its 5,700 triangles. Its buffers take 547,200 bytes, where the shared instanced box took 1,216.
- **Frame cost.** No full-room redraws in any sample. The desktop GPU mean measured 8.19 and 7.51 ms after, against 6.78 before, on the same Intel UHD graphics. The spread between runs is too wide to pin it on this change. Handset timings remain open.
- **Checks.** 283 studio tests (282 before, plus the new geometry test) and 300 assistant tests pass. Retrieval, typecheck, lint, the build, the script budget and 64 browser checks also pass. The merged tree is the lane's tested tree.
- **Captures re-encoded.** The lane stored its captures losslessly, 9.8 MB in all. The coordinator re-encoded them as lossy WebP, 712 KB in all, and committed the report with them instead of the lane's docs commit 6cdeddd.

### `r3-trace` merged, 5 December

Merged locally as 024ded9, from the lane's commits 8a87d55 to e9c2fe4. The report is `r3-trace-report.md`. Its twelve captures were already lossy WebP, 908 KB in all.

- **What it shows.** One disclosure under a finished written answer, in the Studio and at `/ask`. It covers the search with its ranked passages, the writing time, the quote check and Ask's record.
  - It never shows under a search-only or declined answer, a failed run or a stream still running.
  - A new question closes it.
- **Where the figures come from.**
  - The source count: the catalog's published records.
  - The passages, their scores and the search time: the retrieval event.
  - The writing time: the done event's time less the search time, so it also covers checking the reply.
  - The quote count: the answer's citations.
  - The footnote: `lib/assistant/ask-record.ts`.
  - The writer is always "An AI model".
- **Two changes at `/ask` beyond the trace.**
  - The answer's passage numbers now follow the search ranking, so they match the trace and the source list.
  - An opened passage marks its quote, so "Open a numbered passage to see its quote marked" is true on both pages.
- **Held for a fix on phones.** The panel rises to 10 px under the cards as specified, but it follows their float every frame. So the text being read drifts with the cards, and the page lays out again on every frame. At 390 × 844, opening the trace added 6.52 ms of main-thread work per frame, against 2.79 ms at 1440 × 900. `r3-trace2` holds the panel still, as "The answer trace" now says.
- **Checks.**
  - Passing: 282 studio tests and 304 assistant tests (300 before, plus the trace's four), retrieval, typecheck, lint, the build, the script budget and 120 browser checks.
  - Scripts across all routes grew by 2,033 Brotli bytes.
  - The merged tree also holds the corner lane's changes, which this lane never ran with. `r3-trace2`'s baseline runs them together.

### `r3-inspect` merged, 5 December

Merged locally as ffc714e, from the lane's commits 27718db to 57575ca. The report is `r3-inspect-report.md`. Its fourteen stills and four review stills were already lossy WebP. The raw measurements stay with the report as its evidence: `r3-inspect/verification.json`, 218 KB, and two small frame files.

- **The way in**, as the board showed.
  - "What's on the screens?" and **Inspect the studio**. The button glows once a visit, then reads **Leave inspect mode** in the same place.
  - Escape also leaves, and each change is announced.
- **The room as warm line work.**
  - It is drawn once from the room's own colour and depth, and kept. The robot stays live in colour.
  - The fade takes 350 ms, or none with reduced motion.
  - The camera holds its resting view, and on leaving it returns to where it was.
- **Four blueprint faces.** Every row comes from the catalog.
  - The raised screen reads STATUS "Research in progress" and SOURCE "Owner-reported", dated by the newest log line or else by the catalog's record. The PRIVATE row is gone.
  - Its rows sit in one table, `blueprint-data.ts`, ready for when Owen picks the research lines.
- **Pinned notes:** Ask, One beat, Dissertation and research, Projects, and How this studio is built, plus tags for music, keyboards and coffee. The notes are HTML that screen readers reach; the lines and pins are decorative.
- **Where the figures come from.**
  - **BUILD:** the commit and the UTC date. `next.config.mjs` stamps them at build time from Vercel's commit or the checkout, and shows LOCAL BUILD without either. The hook reads no other variable and cannot fail the build.
  - **SCRIPT and PASSING:** `components/studio/inspect/verified-record.ts`, labelled with its commit and date.
    - Only `scripts/refresh-studio-inspect-record.mjs` writes it, after a clean build in which every command passed.
    - It now reads 6b4dabd on 5 December: 459 KB of Brotli script, and 282 scene, 304 assistant and 17 retrieval checks.
    - The joined branch has more tests than that, so `r3-join` refreshes the record once the last lane is in.
  - **Ask's line:** `lib/assistant/ask-record.ts`, the same bytes `r3-trace` uses.
- **Frame cost.** The line drawing is made once, on first entry, and reused.
  - At rest in inspect mode, the desktop used 1.82 ms of CPU and 6.04 ms of GPU per frame, against 3.51 and 6.56 ms in the colour room before.
  - The phone, with the robot out of its view, submitted no frames at all.
- **Held for a fix.** The review found two layout faults, now rules under "Notes in inspect mode".
  - The build block covers a screen's title at 1280 by 720, 1024 by 768 and 844 by 390.
  - At 1024 by 768 the coffee tag sits on the notebook while the mug is under two notes.

  `r3-inspect2` fixes both, and also the folded heading that wraps at 320 by 568.
- **Checks.**
  - Passing: 282 studio and 304 assistant tests (300 before, plus four for inspect), retrieval, typecheck, lint, the build, the script budget, 112 controller checks, 64 reading checks and 129 inspect checks.
  - Scripts across all routes grew by 12,816 Brotli bytes; the drawing and notes load on entry.
  - Neither the corner lane nor the trace lane ran with this one. `r3-inspect2`'s baseline is the first run of all three together.

### `r3-trace2` merged, 5 December

Merged locally as 795b1ae, from the lane's commits 228db05 to 4020117. The report is `r3-trace2-report.md`.

- **The panel holds still.** On phones, once the trace is open and the rise has finished, the panel's top and height do not move.
  - Over a full 133-second cycle of the robot's bob and the cards' float, the stage wrote the panel's position 0 times, where before it wrote it 15,818 times.
  - The closest any card came to the panel was 10.002 px.
  - The panel rises 113.53 px at 390 × 844 and 106.63 px at 360 × 800.
- **The cards hold their places** around the robot's still pose while the trace is open, as decided on 5 December. They keep floating and following the robot's bob, their widths hold, and none changes row.
  - The nearest a card came to the robot's head was 2.53 px at 360 × 800. That is measured to the head's bounding rectangle, and the helmet is round. With reduced motion it is 5.86 px.
  - While the panel rises, card numbers and titles stay at least 20 px clear of it.
- **Frame cost.** On a phone, the open trace now costs 1.76 ms per frame more than the closed one, against 6.54 ms before.
  - The panel's scrolling body is now contained, `contain: layout paint`, but only while the trace is open on a phone.
  - The desktop showed no consistent difference across three paired samples, so `r3-trace`'s 2.79 ms there was noise.
- **Checks.** 283 studio and 305 assistant tests pass, as do retrieval, typecheck, lint, the build, the script budget, 113 controller checks and 142 trace checks. Its baseline was the first run of the corner and trace lanes together, and it passed.
- **Running the trace verifier** now takes `STUDIO_TRACE_PORT` and `STUDIO_TRACE_DEBUG_PORT`. The answer stand-in takes the port above the site.

### `r3-inspect2` merged, 5 December

Merged locally as ea6dc62, from the lane's commits 3c99b86 to aba07e6. The report is `r3-inspect2-report.md`.

- **No open note covers a screen** at any of the 23 sizes measured, across a full robot beat. The smallest gap to a screen is 0.99 px. That meets the rule, and the coordinator judged it fine in the stills.
- **Folding**, at the sizes measured:
  - The build block alone folds at 1024 × 768, 667 × 375 and 320 × 844.
  - The build block and Projects fold at 320 × 480, 320 × 500, 320 × 568, 375 × 667 and 568 × 320.
  - The single **Notes** heading takes over at 320 × 400, 320 × 360 and 480 × 270. At 320 px wide it takes over below 464 px tall; at 480 px wide, below 412 px.
- **Tags:**
  - All three show at 1440, 1920 and 2560 wide.
  - Music and keyboards show at 1280 and 1366, and keyboards alone at 1024.
  - Music shows on landscape phones, and none show on portrait phones.
  - A tag that is left out stays in the accessibility tree.
- **Other clearances:** labels and controls stay at least 0.99 px from a tagged object and 5 px from each other. They stay 13.38 px from the visor and 5 px from the bottom-bar button.
- **Folded headings** measure one line at every size.
- **The approved bounds capture:**
  - `build-studio.ts` reads the mug's, keyboard's and headphones' bounds before batching.
  - `types.ts` and `lib/studio-contract.ts` carry them.
- **Frame cost at rest, desktop:** CPU 2.23 → 1.50 ms and GPU 6.30 → 5.81 ms mean. The phone submits no frames at rest. Draw calls and triangles are unchanged.
- **Checks:** all of these pass:
  - 283 studio, 310 assistant and 17 retrieval;
  - typecheck, lint, the build and the script budget;
  - 113 controller, 64 reading, 314 inspect and 120 trace.

  The lane's base was 741a432, so `r3-trace2` was not in it. `r3-join` runs everything together.

### `r3-join` merged, 5 December

Merged locally as e5d8334, from the lane's commits 5dda5a4 and cd08673. The report is `r3-join-report.md`.

- **Every check passed together** on b7ca401, the first checkout with both `r3-trace2` and `r3-inspect2`:
  - 283 scene, 311 assistant and 17 retrieval;
  - typecheck, lint, both builds and the script budget (459,467 Brotli bytes);
  - 113 controller, 64 reading, 314 inspect and 142 trace.
- **The PASSING record** now reads 459 KB and 283 / 311 / 17, measured at b7ca401. Before, it read 458,734 bytes and 282 / 304 / 17 at 6b4dabd. The still at 1440 × 900 shows BUILD 5dda5a4, with SCRIPT and PASSING citing b7ca401.
- **Frame cost at rest, desktop:** the second sample, at 5dda5a4, came out slower (CPU 3.78 ms against 2.57 ms mean). The only change between the two revisions is the record's four numbers, so the coordinator reads it as noise between single six-second samples.
- **For a later lane:** the inspect verifier hard-codes Chrome's port 9372. The lane redirected it to 9374 with a temporary preload. Making it configurable, as the trace verifier's ports are, saves the next lane that step.

### `r3-research` merged, 5 December

Merged locally as 65431d9, from the lane's commits 86926d5 to 42d23e5. The merged tree is the lane's own, so its checks stand for the branch. The report is `r3-research-report.md`.

- **The page.** `/research` carries the approved mock word for word. It renders on the server. Next adds one small file to register the route, but no paper title or note appears in any browser script.
- **His reading notes.** `lib/research/papers.json` matches the coordinator's handoff byte for byte, so the 16 notes read exactly as he wrote them. Spelling fixes, if he chooses them, change only that file.
- **The raised screen** shows Latest, The question, The plan and The practice run, and selecting it opens `/research`. Every card fits its face. The practice run's figures sit at the foot of the card, where the old figures sat.
- **Ask's dissertation source.**
  - It gains three sections: "The research question", "How it will be tested" and "The practice run's figures". Its four practice sections are unchanged.
  - Its links point to the matching sections of `/research`.
  - The catalog version is 2026-12-05.1.
  - Three new retrieval fixtures pass along with the original 17.
- **Elsewhere:**
  - The dissertation face's STATUS reads "Practice run completed".
  - `/work/dissertation` redirects permanently to `/research`.
  - Research sits beside Writing in every content page's nav and in the studio's document fallback.
  - The inspect verifier reads `STUDIO_INSPECT_DEBUG_PORT`, and defaults to 9372.
- **Assertions changed, with the coordinator's approval and still exact:**
  - the screen, route and catalog URL tests;
  - the evaluator's totals, now for 28 questions;
  - `verify-studio-screens.mjs`, which takes its click target from `RESEARCH_DESTINATION`. It no longer compares the raised face with the 3 December preview, since the owner approved new cards for it.
- **Checks:** all of these pass:
  - 283 scene, 317 assistant and 20 retrieval;
  - typecheck, lint and both builds;
  - 113 controller, 64 reading, 314 inspect, 142 trace and 41 screen;
  - 64 research checks in Chrome at 1440 × 900, 1024 × 768, 390 × 844 and 320 × 568.
- **The PASSING record** reads 461 KB and 283 / 317 / 20, measured at 41a4dc2. Scripts grew by 1,767 Brotli bytes (0.38%), with one file added.
- **The next live run on the preview** will make 23 model calls instead of 20, because the retrieval fixtures grew. The 1 December record stays as it was.
- **To check later:** Ask's links to the four practice sections land inside the closed scoring panel. Chrome opens a closed panel when the link targets something inside it. Check that Safari and a real phone do the same.

### `r3-tablet` merged, 5 December

Merged locally as fd19862, from the lane's commits 01954ff to 2af792b. The merged tree is the lane's own. The report is `r3-tablet-report.md`. It went live on 5 December, when the owner said yes.

- **Why.** After going live, the coordinator swept the live site at about 50 window sizes. Phones and windows 1100 px and wider were clean. Between 768 and 1100 px:
  - The bar's middle column shrank to about 50 px. The 166 px Inspect switch spilled over TypeForge and Look left, and most clicks on TypeForge reached Inspect.
  - Upright tablets had no Ask entry once the room settled.
  - On upright tablets the lamp's light bar shone through the header copy, at contrast as low as 1.00:1.
- **The change.** It is all in `app/studio/studio-room.module.css`:
  - From 768 to 1100 px wide, the bar's middle column is never narrower than the Inspect switch, so the project links wrap instead.
  - Upright tablets (portrait, 48rem and wider):
    - The bar stacks into two rows: Projects and its links, then Inspect at the left with Ask and the look controls at the right.
    - The phone's Ask button shows once the room has settled and the robot is out of the shot.
    - The header backdrop reaches across the copy and fades out above the highest screen. Each fact takes one line.
    - Short upright tablets tighten the facts' spacing.
- **The coordinator's calls during the lane:**
  - Wider facts on upright tablets, because after rotating the Study lines sat on the raised screen.
  - Tighter facts spacing at 1120 px tall and below.
  - Two rows for the bar on upright tablets, because the first project title wrapped at 768 px.
- **Unchanged:** every bar control and header element keeps an identical box at 1180 × 820, 1280 × 800, 1366 × 1024, 1440 × 900, 390 × 844, 360 × 800 and 844 × 390.
- **Checks:**
  - 283 scene, 317 assistant and 20 retrieval;
  - typecheck, lint and both builds;
  - 113 controller, 64 reading, 375 inspect, 41 screen, 64 research and 142 trace;
  - 341 in the new `scripts/verify-studio-bar.mjs`.
- **Results:**
  - 303 settled centre clicks hit their own control.
  - On upright tablets, header contrast is at least 5.37:1, and the copy clears every screen face by at least 17.79 px.
  - The PASSING record still holds, since its three suites kept their totals.
- **Open, and older than this lane:**
  - In landscape windows 880 to 960 px wide (at 800 px high, and at 960 × 940), the Before and Study lines sit on the raised screen, by up to 49 × 20 px.
  - From 880 to 1180 px wide in landscape, the lamp's light bar reaches the role line. Against the bar's brightest pixel the role reads 4.14:1 to 4.25:1, under the 4.5:1 target for text of its size.
  - At 1280 px and wider, the end of the bar sits just above the name, inside its line box. The strict test reads 2.70:1 at 1440 × 900 and 2.99:1 at 1366 × 1024. In the 1440 × 900 still, the letters themselves sit on the dark wall.
  - After a rotation the camera settles at a different heading than on a fresh load: yaw −4° and pitch −6°, against −13° and −8°. Both pass the new checks.

## Live, 5 December

- **The push.** With the owner's word, `main` moved from e42b010 to 0d4e816 as a fast-forward of this branch.
  - Vercel's production deployment finished at 17:51, and CI passed at 17:52.
  - owencdev.info now serves the studio, with Ask's written answers on.
- **Checked on the live site:**
  - `/`, `/research`, `/work`, `/writing` and `/ask` load.
  - `/work/dissertation` answers with a permanent redirect to `/research`.
  - The old site was a single page. Its `/cv/Owen_Cheung_CV.pdf` and `/projects` links were already missing, so no working address was lost.
- **The tablet fix.** With the owner's word, `r3-tablet` followed later on 5 December, as a fast-forward of `main` from 0d4e816.
