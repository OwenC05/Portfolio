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

## Still open

- **The current role's title.** The preview's line, "AI engineer at LexisNexis Risk Solutions", follows his CV, and he approved the preview. The site's sources say "AI engineering contractor". The line stands unless he says otherwise.
- **The research log's first lines.** These must be his own words. Until he sends them, the log is empty and the raised screen shows only the published account.
- **Three designs shown to him on the board, awaiting his answers:**
  - the invitation to inspect mode, in version 2;
  - the writing page as a research log, in version 2;
  - where the answer trace sits in the Studio's answer view, in version 3. It is recorded under "The answer trace" below.

## Thinner bezels

These are the figures the coordinator rendered, in `monitor()` in `components/studio/scene/build-studio.ts`:

- **Housing:** `[width + 0.06, height + 0.06, 0.1]`, down from `+ 0.13`. That leaves 0.03 of black on every side.
- **Metal strip** under each screen: removed.
- **Selection border plane:** `[width + 0.022, height + 0.022]`, down from `+ 0.055`. That leaves 0.011 of bronze on every side.
- **Hinge block:** at `y = -height / 2 - 0.095`, up from `- 0.13`.
- **Cable:** starts at `-height / 2 - 0.03`, up from `- 0.05`.
- **Unchanged:** the screens themselves, their place and their textures. The screen corners on the page are identical to the pixel.

## The answer trace

The coordinator mocked this on the live room on 3 December and showed it on the board, version 3. It waits for the owner's answer.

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
- **The reading view.** `/ask` gets the same link under each answer.
- **The model is never named.** The server already sends only "an AI model" as the writer, and the trace must never show anything else.
- **Wording changed from the preview.** The trace claims only what the site checks:
  - "Given only those passages" replaces "Wrote from those passages only", because the site checks the quotes, not every sentence;
  - "none failed the checks" replaces "none refused".

## Lanes

Each lane is one Codex worker in its own worktree and branch, cut from `feature/studio-round3`. A lane edits only what it owns.

| Lane | Builds | Owns |
| --- | --- | --- |
| `r3-read` | The ten-second read | `RoomHeader` in `app/studio/StudioShell.tsx`; the hero rules in `app/studio/studio-room.module.css`; the hero fields of `studioProfile` in `lib/studio-content.ts`; the hero assertions in `tests/assistant/studio-panel.test.cjs`; a new `tests/assistant/studio-read.test.cjs`; a new `scripts/verify-studio-read.mjs` |
| `r3-screens` | The loops, the raised screen's link, thin bezels and the research log's data | `components/studio/scene/textures.ts`; `monitor()` in `scene/build-studio.ts`; new files under `scene/screens/`; the parts of `scene/controller.ts` that draw, refresh and pick screens; `scene/verify-controller.mjs`; the scene part of `lib/studio-contract.ts`; the selection handling in `components/studio/StudioExperience.tsx` and `StudioScene.tsx`; a new `lib/knowledge/research-log.ts`; tests and verifiers for these |
| `r3-inspect` (later) | Inspect mode | Starts after `r3-screens` is merged and the owner has seen the invitation |
| `r3-trace` (later) | "How this answer was made" | Starts after the owner has seen where it sits |
| `r3-blog` (later) | The writing page as a research log | Starts after the owner has seen its design |

`r3-read` and `r3-screens` both touch files that sit beside each other: `StudioShell.tsx` and `StudioExperience.tsx`. Neither edits the other's part. If you need a change in a file you do not own, ask the coordinator.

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
