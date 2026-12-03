# Studio direction, round 2

29 November 2026, updated 30 November. Branch `feature/studio-round2`, cut from `feature/portfolio-assistant` at 6f11d6e. This file records what the owner decided, what is still open, and how the engineering is split. Every lane reads it before starting. The four lanes were joined on 30 November. What the join found, what he decided that evening and the lanes that follow are at the end.

## What the owner decided

All on 29 November 2026, in conversation with the coordinator. Quotes are his words.

- The studio is "heading in the right direction". He asked for three things: the robot "slightly less realistic" with "a slight warm glow around it" that shows it can be clicked; an arrival that tells a visitor what the place is and what to do; and a better interface around the 3D area.
- Shown three robot treatments, he picked the cartoon one: "i like the toon version".
- He then asked to "remove that ring at the bottom of the robot" and to make "all its body parts move in sync, but individually".
- He said the project sheet "looks weird and not very nice" and asked for other ideas. Shown three, he said "beside the screen and on the screen look good". The third, a full case study page, is not carried forward.
- He asked for all non-design work to be built by Codex workers in parallel, while the look is still discussed with the coordinator.
- Later the same day: now "that everything is warm, when talking to the assistant, we should have the same warm glow for all of that". The Ask hologram, its threads, its cards and the chat therefore move from cyan to the warm glow. The coordinator designed that palette and applied it at the join; no lane changed a colour for it.

## Decided on 30 November 2026

The owner read the board for the joined build and answered its six choices: "the recommendation for the following are good: 1,2,3,5,6. 4. should say data scientist and ai engineer". The recommendations were the coordinator's. In the board's order:

1. **The two sheets.** "Beside the screen" opens first. A button in the sheet brings the project forward onto the screen for long reading, and takes it back. The `?sheet=` switch goes.
2. **Type.** Besley with Hanken Grotesk. National Park and the `?type=` switch go.
3. **Home page.** The studio becomes `/` and the older template retires.
4. **Words.** The role line reads "Data scientist and AI engineer". He did not comment on the sentence "This is my studio. Open a screen to read a project, or ask the robot about my work.", so it stays as the coordinator's draft.
5. **A phone opens on the robot** and eases across to the desk.
6. **Ask writes answers.** He first agreed to Amazon Nova Micro through the Vercel AI Gateway with a hard cap of $5 a month. Later the same evening he changed where the answers come from: "it seems the claude plan comes with included monthly api credits, lets use that for the llm". So a Claude model writes the answers through the Claude API, paid from the monthly API credits that come with his Claude plan. The $5 a month stays as the cap, set as the spend limit of a Console workspace that only the site uses. The code is built and tested with the feature off. Nothing is switched on and no model is called until he has linked the credits, made the key and said go.

What the coordinator checked about those credits on 30 November, on Anthropic's page "API credits for Max, Ultra, and Team plans": a Max plan includes $100 a month and an Ultra plan $200, claimed on claude.ai under Settings, Billing, API credits by linking one Claude Console organisation. They pay for the Claude API through any key of that organisation, and not for Claude Code or the Claude apps. Every key and workspace of the organisation draws on the one balance. They lapse at the end of each billing cycle. No payment method is needed, and when the balance is spent, requests fail until the next credits arrive and nothing is charged to the plan.

Later on 30 November he settled where the key lives and how the first live test runs. On the key: "i wont be adding the key to the pc we can test directly on vercel. key has been added to production and preview". The coordinator then asked four things, and he answered: the workspace had no spend limit yet; the round 2 build may be pushed to GitHub as preview branches, never `main`, once the Claude API code is merged and passes its checks; the first live test uses Claude Haiku 5.5 alone; and the coordinator sends the evaluation's 25 questions to the preview. Then: "added limit and changed api key variable in vercel". He did not state the amount of the limit. What follows from this is under "The live test on Vercel" below.

## Still open

These are the owner's choices. Keep each one a small change, and do not settle any of them in code.

- Any further live run. Two ran on 1 December, under "The live test, 1 December" and "The push and the second live test, 1 December" below. His approval covered that push and those 25 questions only. Any further push, and any further question to a preview, waits on his word.
- Which Claude model writes the answers. The allow-list is to hold Claude Haiku 5.5, Sonnet 5.5 and Opus 5.5, so the choice is a setting. The notes name Haiku 5.5 first, because he asked for the cheapest when the plan was to pay per question. The coordinator suggested running the evaluation on Haiku and on Sonnet and choosing from the two sets of answers. For the first live test he chose Haiku 5.5 alone. Whether Sonnet is tried after it, and which model the live site uses, are still his.
- Whether Ask names the model that wrote an answer. Since `r2-answers-claude` both surfaces say "an AI model" and neither names the model or its maker. The label is one constant, and the real model stays in the server's log and in the evaluation's output.
- When written answers go live. The key is on the Vercel project for Production too, and the switch is not. Production keeps source search until he sets the switch and the model there and the site is rebuilt.
- The words on the sheet's button: "Reading view" and "Room view". They are the coordinator's.

- The amounts: motion sizes, glow strength, dim levels, and the arrival's timing on a desktop and on a phone. He has seen the arrival only as stills. Keep them as named constants.
- The warm palette for Ask. He asked for it and has seen it as frames; the values are the coordinator's, and they are in the code since the join. Also how the robot's glow behaves while Ask is open.
- The second sentence of the opening words, quoted above.
- How a written answer looks in the hologram, and the words around it. It is in the build since `r2-answers` was merged. The coordinator has been through it in a browser and proposes the corrections under "The answer view, seen in a browser" below. The owner was shown the frames late on 30 November. Unless he says to leave the view as built, `r2-join` makes the corrections.
- How long a phone holds on the robot before it turns, and whether the tag should cross-fade into the full-width Ask button. He has the frames and a local build to watch.
- Whether the hologram's lettering moves to the page's type.

## The direction, as behaviour

**Robot look.** Flat cartoon shading in bands, a dark outline, lamp-coloured eyes. No ring.

**Ring.** The brass tray ring, its projector ring and curtain, and the light shards on it are gone from the picture. The tray node stays as the hologram's anchor and holds its rest pose. Answer cards and their light threads start at the tip of the body. A small light sits at that tip only while Ask is open. It was cyan in the import and has the Ask palette's warm light since the join.

**Motion.** One beat of 3.5 s. The head leads; the body follows about 0.31 s later; the hands follow 0.58 s and 0.70 s after the head, a little apart from each other; the ribbon comes last, one wave a beat. The slow turn and lean take exactly two beats. Follow-through springs let the body trail a hop or a bow, and the hands trail the body. While Ask is open the head's roll and nod, the body's own movement and both hands keep 40% of their motion, so the answer cards hold still; the float, the slow turn and the ribbon carry on in full. With reduced motion nothing moves, as before, with one difference: the tray node stays at its rest pose in every state, where it used to take the tilt of the pose being shown. The eyes keep looking around in their own time.

**Glow.** A soft warm halo behind the robot and a warm edge on its outline. It breathes once a beat, brightest as the head reaches the top, and rises when the visitor points at the robot or its tag. It holds still under reduced motion. It lives on the robot's own render layer so the cached room is not redrawn.

**Arrival.** No splash screen and no Enter button. At once: the name, one sentence and the section links, as plain HTML that reads before the room exists and when it cannot start. Then the room fades up while the view eases in from the left. Settled: the view rests on the desk, the robot turns to the visitor and its tag appears. It plays once per visit; coming back from a project or from Ask goes straight to the settled view. With reduced motion the room appears in place. The join found that the move as first built does not play in a browser; its timing is set out under "The join" below. Since 30 November: the robot is in the room from the first frame a visitor sees, where it used to arrive after the view settled. On a phone, where the resting view leaves the robot out of shot, the room opens on the robot and its tag, holds there, then eases across to the desk, and the Ask button takes over as the robot leaves the shot.

**Interface around the room.** No plates. The name is set large on the dark wall with the role and two sentences under it; the second sentence and the drag hint step back after the visitor's first move. Sections are three text links. Projects are one line of three links. The look controls are quiet icons. Ask belongs to the robot: a tag pinned under it, and on a phone a full-width button whenever the robot is out of shot.

**Project sheet.** One native dialog, as today. "Beside the screen": a reading rail docked on the right in the room's own dark; the camera turns to the monitor that was picked and holds it in the open part of the room; previous and next move to the neighbouring project and the camera follows; under `SHEET_STACK_QUERY` (`lib/studio-layout.ts`) the rail becomes a bottom sheet and the monitor sits in the strip above it. "On the screen": the monitor brought forward as a wide two-pane panel while the room dims and the camera leans in. Both add a diagram of the project drawn from words already in its text, the three facts at reading size, "Project 1 of 3" with previous and next, the repository link as a button, and no box around the title. While either sheet is open the room's own text and controls fade out. Since 30 November: a project always opens beside the screen, one button in the sheet's bar moves it onto the screen and back, and the choice holds for the rest of the visit.

## Measured on the prototype

From 30 s traces in a 1440 by 900 window, where one millimetre of the robot is 0.44 px. These describe what the owner saw; verifiers should pin the rig's own units, derived from `SYNC` in `motion/rig.ts`, not these screen numbers.

| Part | Shipped at 6f11d6e | Prototype |
| --- | --- | --- |
| Head | floats 13 px, once every 3.5 s | the same float; it sets the beat |
| Body | locked to the head, 0.1 px between them | peaks 0.31 s later; the neck gap opens and closes by 7 px |
| Hands | 4 px against the body, 0.06 and 0.08 s after the head | 10 and 12 px against the body, 0.58 and 0.70 s after the head |
| Ribbon | its own flutter, every 1.25 s | one wave a beat |
| Turn and lean | every 6.2 s, unrelated to the float | every 7 s, exactly two beats |
| Glow | every 4.2 s | once a beat |
| Same float 7 s later | no, up to 2.3 px apart | yes, to within 0.01 px |

Not measured: frame times, on any device.

## What the first commits are

1. An import of the scratch prototype: the content of the patch the owner reviewed. It is driven from the address bar and has no tests. It is not production code.
2. The contract between the page and the scene: `ProjectFraming`, `projectFraming`, `arrival` and `onArrivalSettled` in `lib/studio-contract.ts`, and `SHEET_STACK_QUERY`, `SHEET_RAIL_MAX_REM` and `SHEET_RAIL_SHARE` in `lib/studio-layout.ts`. Declared only; nothing reads or passes them yet.
3. `protoFlags()` in the rig returns the chosen values and no longer reads the address bar, so the robot verifiers load.
4. This file.

The import breaks the branch's checks. These are the results on the tree of commit 3, exported without `design/` and run on 29 November 2026 with the studio tests one file at a time:

| Check | Passing | What fails |
| --- | --- | --- |
| `verify-robot`, `verify-cleanup` | 28 of 30 | Two tests in `verify-robot` expect the tray's settled pose to follow its target. The rig now holds the tray at rest. |
| `verify-motion`, `verify-envelope` | 18 of 22 | Four tests in `verify-motion`: the old idle numbers, the tray tilting while presenting, the tray after `settle()`, and the gaze limits, where the head reaches 14.04 degrees of yaw and 9.48 of pitch against 14 and 9. |
| `verify-controller` | 12 of 86 | 73 reject the new import `./robot/proto-look`, and one mutation check fails for the same setup reason. The behaviour differences are behind these. |
| Assistant tests | 139 of 159 | 19 with `window.dispatchEvent is not a function` in the experience harness, one with `useEffect is not a function` in the shell harness. |
| Retrieval evaluation | passes | |
| `verify-pilot`, `verify-full-kit`, `verify-types`, typecheck, lint, build, JavaScript budget | not measured | They read `design/`, which the export left out. |

Each lane measures its own baseline in its own worktree before changing anything.

## Lanes

Each lane is one Codex worker in its own worktree and branch, cut from `feature/studio-round2`. A lane edits only what it owns.

| Lane | Owns |
| --- | --- |
| `r2-motion` | `components/studio/scene/robot/motion/**`, `robot/presentation.ts`, `robot/types.ts`, `robot/verify-motion.mjs`, `robot/verify-envelope.mjs`, and the envelope notes under `design/assistant/robot/` |
| `r2-look` | `components/studio/scene/robot/proto-look.ts`, `robot/cards.ts`, `robot/load-robot.ts`, `robot/resources.ts`, `robot/verify-robot.mjs`, `robot/verify-cleanup.mjs`, `components/studio/assistant/holo/**`, `tests/assistant/holo-*.test.cjs` |
| `r2-camera` | `components/studio/scene/controller.ts`, `scene/verify-controller.mjs`, `scene/view-config.ts`, `scene/render/**`, `scene/types.ts`, `components/studio/StudioScene.tsx` |
| `r2-shell` | `app/**`, `components/studio/StudioExperience.tsx`, `ProtoProjectSheet.tsx`, `ProtoRobotTag.tsx` and what replaces them, `ProjectEvidence.tsx`, `lib/studio-content.ts`, the `StudioProject` part of `lib/studio-contract.ts`, `tests/assistant/studio-*.test.cjs`, `tests/helpers/**`, `.github/scripts/**` |

Nobody edits `components/studio/assistant/assistant.module.css`, `StudioAssistantPanel.tsx`, `lib/studio-layout.ts` or the scene part of `lib/studio-contract.ts`. If you need a change there, ask the coordinator. `robot/test-support.mjs` is used by both robot lanes: avoid editing it, and if you must, add and do not change, and say so in the report.

Contracts between lanes. Keep these names exactly, so the branches merge:

- **Motion to look.** `motion/rig.ts` keeps exporting `SYNC` with `SYNC.beat` in seconds, `RobotPresentation.time` stays the motion clock in seconds, and `protoFlags()` stays exported, returning `{ sync: true, ringless: true }`. `r2-motion` removes the branches it guards inside the rig; `r2-look` stops calling it. The node `APA_tray` stays a binding of the rig and holds its rest pose in every state.
- **Look to camera.** The module path `./robot/proto-look` and its exports `createRobotProto(asset, scene, liveLayer, options)`, `readProtoOptions(search)` and `RobotProto`, with `update(now, head, tray, camera, attention, reducedMotion, beatTime)` and `dispose()`, keep their names and signatures. `r2-look` changes what is inside them, so that `readProtoOptions` no longer reads its argument, and does not edit `controller.ts`. `r2-camera` adds the module to the verifier's allowed imports with a recording fake and leaves its four call sites in `controller.ts` alone. The coordinator renames the module at integration.
- **Shell to camera.** The page tells the scene what to do only through `StudioSceneProps`: `projectFraming`, `arrival`, `onArrivalSettled`. `r2-camera` removes the scene's reads of `window.__protoSheet`, the `proto-sheet` event and `window.__protoNow`; `r2-shell` removes the page's writes. Neither side adds another window hook. Until the two branches meet, each has half of the wire: prove your half with tests.
- **Layout.** The bottom-sheet rule is `SHEET_STACK_QUERY`, and the rail's width is `min(SHEET_RAIL_MAX_REM rem, SHEET_RAIL_SHARE of the window)`. `r2-camera` uses the constants in place of its copied numbers; `r2-shell` keeps the sheet's stylesheet identical to them and adds a test that fails when they drift, as `COMPACT_QUERY` already has.

## Rules for every lane

- Work only in your own worktree and branch. Commit locally in small commits, with messages in the repository's style (`feat(scope): ...`, `fix(...)`, `test(...)`, `docs(...)`) and a trailer naming your own model. Never push, open a pull request, merge, rebase another branch, or touch `main`, `feature/studio-round2`, `feature/portfolio-assistant`, `feature/studio-v2-after-hours` or another worktree.
- No paid services, credits or cloud GPUs. No Blender and no asset re-export: if the work seems to need a new robot export, say so in the report and stop there. Leave WSL, Discord and other people's processes alone. Use only the port your task names, stop your own servers when you finish, and never stop a process you did not start.
- The look is the owner's. Do not change a colour, size, word, timing or easing unless your task says so. If an engineering constraint forces a visible change, ask the coordinator before making it. Keep every colour of the Ask hologram behind a named constant or custom property with its present value, and write no new test that pins a hologram colour's value.
- Do not loosen a check to make it pass. Where an assertion pins the old design, replace it with one that pins the new behaviour as tightly, and list each replaced or removed assertion with the reason. Do not raise a budget; report the number instead.
- If a check you own fails because of a file another lane owns, do not edit their file. Leave the assertion, and name the lane it waits for in your report.
- Line endings vary by file here, and `.gitattributes` marks most source `-text`, so Git converts nothing: `controller.ts`, `verify-controller.mjs`, `verify-pilot.mjs`, `verify-full-kit.mjs` and `load-full-kit.ts` are stored with CRLF, and nearly everything else with LF. Keep each file's own endings, give new files LF, and before each commit check that `git diff --stat` shows no file with every line changed.
- Match the style of the file you are in: the scene code uses semicolons, the page code does not. Do not run a formatter over files, and commit no formatting-only changes.
- Follow `CONTRIBUTING.md` for the checks. The matrix is in `.github/workflows/ci.yml`; run the studio tests with `--test-concurrency=1` as it does. Only one process may write `.next` in a checkout at a time.

## What every lane reports

- The baseline you measured before changing anything: each command, its exit code and its pass and fail counts.
- The same after your work.
- Every assertion you replaced or removed, and why.
- Your commits, and anything you had to touch outside what you own.
- What you could not verify, and what is left open.

## The join, 30 November 2026

Motion finished on 29 November. The other three lanes did not start that day: each worker opened, but its brief was never submitted. They were started again on 30 November and finished the same day. Each lane's report is beside this file.

The coordinator merged them in this order: motion (3d76dc6), look (726b9e4), camera (01cff92), page (541e43d). The order matters once: the look lane's exact rest assertions for the tray pass only on top of the motion lane. The four lanes share no file and merged without a conflict. The warm Ask palette went on top (b14f70d).

Checked by the coordinator on the merge: typecheck with no error, lint with no warning, the Studio matrix 270 of 270, the assistant tests 169 of 169, the retrieval evaluation 17 of 17, the production build 16 of 16 pages, and the script-size check at 432,267 bytes of Brotli across all routes. With the warm palette: 169 of 169 and 270 of 270 again.

### Seen in a browser

The production build, in headless Chrome on the owner's Windows machine, at 1440 by 900, 390 by 844, 800 by 1100 and 1920 by 1080.

- The resting view, both project sheets at every size, the type switch, the phone layout, and Ask (empty, with four sources, with a card open) match the frames the owner approved. No console error.
- The camera turns to the chosen monitor for all three projects, in both sheets, from a shortcut and from a link straight to a project. At 1440 by 900, previous and next carry it to the neighbouring monitor in both sheets, and Close returns the view to the visitor's own heading.
- The moving robot stays clear of the TypeForge screen and of the wall lights. Overlaying 343 frames across two beats at 1440 by 900 leaves roughly 35 to 40 px between the nearest hand and the screen, and roughly 50 px between the antenna and the nearest light. These are read off the overlay by eye, at the resting view only.
- The arrival move does not play. The room's first frame takes 1,558 ms to draw at 1440 by 900 and 1,362 ms at 390 by 844, and the move's 1,400 ms clock starts at that frame's timestamp. The next frame is already at the resting view. The visitor sees the room fade up in place. A second long frame, 657 ms, falls where the robot appears.
- On a phone the build rests on the desk with the robot out of shot, and its move comes from the left. The owner's board proposes opening on the robot and easing across to the desk. This file left that out, so the gap is the direction's and not a lane's. It is listed under "Still open".
- Pointing at the robot raises its glow and turns it to the visitor, but its tag fills with the lamp colour only when the pointer is on the tag itself. The board shows both lighting together. `r2-arrival` has this.
- The two older browser scripts under `scripts/` stop early on expectations from before round 2, so most of what they check has not run against it.

### What follows

Two more Codex lanes, cut from b14f70d. Their briefs hold the detail.

| Lane | Does |
| --- | --- |
| `r2-arrival` | Renames the look module (`robot/look.ts`, `createRobotLook`, `RobotLook`) and drops the `proto` prefix from scene names. Makes the arrival play in a browser and proves it there. Lights the robot's tag while the visitor points at the robot. |
| `r2-browser-checks` | Brings the two older browser scripts up to date, extends them to the sheets, the camera's framing and the hologram's origin, and reports page defects without fixing them. |

The arrival's timing, as given to `r2-arrival`. These are the coordinator's first values and the owner has not seen them moving.

1. The move is measured in frames the visitor can see. Its clock starts on the frame after the room's first frame has finished drawing. Each frame advances it by the time since the last one, capped at 50 ms, so a long frame pauses the move and never skips it.
2. 12 degrees from the left, 1,400 ms, cubic ease-out, as first built.
3. The room fades from nothing to full over the first 900 ms of the move. The hold at 55% opacity came from a still made for the owner's board and is not part of the motion.
4. The robot arrives after the view has settled, and nothing may block a frame during the move.
5. Any input, a project, Ask, reduced motion turning on or the page being hidden ends the move where it is, and the room reaches full opacity within 200 ms.
6. No move for reduced motion, a link straight to a project, Ask already open, or a second visit in the same tab.

### The arrival joined, 30 November

`r2-arrival` finished at 50022c0 and was merged as 1284767. Its report is beside this file. The coordinator then recorded a first visit to the production build in headless Chrome on the owner's machine, at both sizes.

- The move plays. At 1440 by 900 the view turns 12 degrees over 1,399 ms on a cubic ease-out, and the room reaches full strength 0.70 s into it. At 390 by 844 the turn takes 1,367 ms.
- Nothing blocks during the move. The room's long first draw (2,084 ms in this recording, on a busy machine) ends before the first visible frame.
- The robot arrives late and all at once. It is requested only after the view settles, so at 1440 by 900 it appears about 0.65 s later, in one step, after a frame that holds the page for 548 ms. A visitor who starts to drag as soon as the hint appears meets that frame. `r2-phone-arrival` changes this.
- The production build fails now and then at the font step. Google sometimes serves National Park's files from a URL that `next/font` cannot read; one request in three did so on 30 November, and Besley and Hanken Grotesk were unaffected in three tries each. Removing National Park, which the owner has now chosen against, removes the fault. Until then, run the build again.

### The browser checks joined, 30 November

`r2-browser-checks` finished at d745b6b and was merged as 37d7048. Its report is beside this file. It brought the two older browser scripts up to date with round 2 and changed no application code. Against a production build of b14f70d, three runs in a row gave the same results.

- `scripts/verify-studio-assistant-lifecycle.mjs` passes 84 of 84: both sheets, the camera's framing of the picked monitor within 2 CSS px, paging, resizing across the stack breakpoint, focus return, and idle drawing.
- `scripts/verify-studio-assistant-browser.mjs` passes 38 of 46. Its eight failures come from three defects in the page, and the report gives the smallest reproduction of each.
- **F1.** On a phone, closing Ask with Escape leaves keyboard focus on the document body. It should end on the full-width Ask button. Focus goes first to the robot's tag, which is in shot while Ask frames the robot, and is lost when the view returns to the desk and the tag hides. Four checks.
- **C1.** Several paints on the answer cards use fixed colours and do not follow the `--holo-*` properties: borders, shadows, highlights, the scanline and the shimmer. Three checks.
- **C2.** The same for the threads' glow, flow and spark. One check.

A visitor does not see C1 or C2. Every fixed colour in the stylesheet is one of the warm ones, and none of the old cyan is left. What they cost is that the Ask palette, which is still the owner's to tune, cannot be changed in one place.

### The written answers joined, 30 November

`r2-answers` finished at f490c83 and was merged as 3aa7baa. Its report is beside this file. With the switch off, which is what ships, the panel's words, structure and requests are unchanged. With it on, Ask writes a short answer above the passages.

- The worker's evidence, on its own branch: typecheck and lint clean, 274 Studio checks, 206 assistant tests, 17 of 17 retrieval fixtures, 16 of 16 pages with the switch off and with it on, and 28 production Chrome cases across 1440 by 900 and 390 by 844. Static JavaScript grew by 3,515 bytes raw and 1,104 gzip.
- Every provider reply in that evidence came from a stub on the loopback address. No model was called.
- The Studio page is static, so it reads the switch when the site is built. Switching on needs a build with the switch set. A changed setting alone does nothing.
- The evaluation script asks 25 questions: the 17 retrieval fixtures and 8 policy probes. 20 of them reach the model, and 5 are declined before it for want of a passage. The requests in the rehearsal averaged about 2,250 characters.
- It was built for Nova Micro through the gateway, as briefed. `r2-answers-claude` replaces that.
- Not yet done when this was written: the coordinator had not been through the answer view in a browser, the owner had not seen it, and the two older browser scripts had not run against this code. Screen-reader speech is unverified. The worker checked the accessibility tree only.

### The phone arrival joined, 30 November

`r2-phone-arrival` finished at 9679139 and was merged as 0e02b51. Its report is beside this file.

- On every device the robot's file is requested with the room, and the robot is drawn once behind the transparent canvas before the arrival's clock starts. The room waits at most 800 ms for it. A robot that is later than that, or that fails to load, leaves the plain arrival as it was and joins after the settle.
- On a phone the opening view faces the robot, at yaw 17 and pitch -8. The room fades up over 900 ms with the view still, the tag becomes pressable, the view holds to 1,400 ms and then turns 30 degrees to the desk over 1,800 ms on a cubic ease-in-out. The page's recovery limit rose from 5,000 to 6,500 ms.
- The worker's evidence: 90 browser navigations pass, 40 at 1440 by 900 and 50 at 390 by 844, five of every case, including a robot delayed by 3 s and one that fails to load. 280 Studio checks.
- The coordinator recorded a first visit to the joined build (4b2126e, written answers off) at both sizes, one recording each, on the owner's machine with other work running. At 1440 by 900 the robot is in the first visible frame, the view settles 1,363 ms after that frame, the tag shows 43 ms after the settle, and the longest gap between frames is 39 ms. Before this lane that gap was 548 ms and the robot came 650 ms after the settle. At 390 by 844 the view opens on the robot, the tag shows at 901 ms, the turn runs from 1,450 to 3,135 ms and the view settles at 3,215 ms, with a longest gap of 34 ms.
- Seen and not yet judged by the owner. The tag is on screen for about half a second before the phone's view starts to turn. The tag gives way to the full-width Ask button within one frame as the robot leaves the screen. The shade behind the opening words dims the tops of the wall lights during the phone's opening.
- A physical phone is unmeasured.

### The home page joined, 30 November

`r2-home` finished at ac24c26 and was merged as 4b2126e, without conflict. Its report is beside this file.

- The studio is `/`. `/studio` answers 307 to `/` and keeps the query string. The route moved to `app/(studio)/page.tsx`, and the written-answers switch followed it there in the merge. The old template home page and the eight files only it used are gone, with National Park and the `?type=` and `?sheet=` switches.
- The sheet's button reads "Reading view" beside the screen and "Room view" on the screen. In the phone layout it is its icon alone, with the same name. The choice lasts for the visit, and a reload starts in the room.
- The role line reads "Data scientist and AI engineer" from one value. A phone has a shade behind the opening words.
- The worker's evidence, with written answers off: 274 Studio checks, 174 assistant tests, 17 of 17 retrieval fixtures, 15 of 15 pages, the lifecycle script 178 of 178 and the smoke script 38 of 46 with the eight known failures, three runs each.
- The coordinator's run on the joined branch at 4b2126e: typecheck clean, 280 Studio checks, 209 assistant tests, 17 of 17 retrieval fixtures, and a production build of 15 pages with written answers off. Lint and the browser scripts were not run on the join. In a browser at 1440 by 900 and 390 by 844: `/` shows the studio with the new title, description and role line, only Besley and Hanken Grotesk load, `/studio` and `/studio?x=1` forward, and the button moves an open project between the two views at both sizes.
- **Open, for `r2-join`.** On this lane's starting commit the unchanged lifecycle script stopped at its 48th check. The script enters a project by calling the page's router directly. The router scrolled toward the project's section of the document, the scroll lock held the room 959 px out of place, and Chrome suspended the canvas. The lane changed the script to ask the router not to scroll, and added a full navigation to a project link, which lands correctly. Nobody has yet shown whether a visitor can reach the displaced state through a link on the site or the back button.
- The lane's browser checks left about 5.92 GiB of temporary Chrome profiles under `%TEMP%\portfolio-r2-home-85b9d860`, in `base-life-1`, `base-smoke-1` and `base-repeat-smoke-1`. The worker's automatic review blocked their bulk removal. The coordinator has not removed them and has told the owner.
- Left as they are: the old theme helpers in `lib/utils.ts`, and stale paths in `.gitattributes`.

### The answer view, seen in a browser, 30 November

The coordinator built the branch at 0e02b51 with the switch on and went through the answer view at 1440 by 900 and 390 by 844. Every reply came from a stand-in server on the loopback address, and no model was called. The bundled stub's good reply is two passage openings joined by a blank line, with the citations reversed, so it does not look like a model's answer. The coordinator therefore also served two answers of its own wording, written from the four LexisNexis passages: one of 527 characters with three citations and one of 303 with one.

- What works. A cited passage keeps its filled number on its card and an uncited one fades. Pressing a chip opens the passage with the quoted sentence marked. The declined and the unavailable states are calm, carry no red, and offer the owner's contact.
- On a phone the answer is cut. The scrolling area is 304 px tall, and the question, the heading and the timing line take 159 px of it. Half of the 527-character answer shows, and none of its sources. The 303-character answer loses its last line and its source.
- The heading "Found N matching sources" is the largest type in the panel, above the answer. The note under the answer and the line under the question box both say "Written by an AI model". The chips follow the reply's order.
- With the second card opened at 1440 by 900 the reading card covers half the robot's head. That placement is older than this lane.
- The corrections go into the `r2-join` brief: the answer leads, the count moves into the From row, one disclosure, a phone brings the answer's first line to the top, chips in number order, "no answer" in the declined state's small line, and an opened passage that keeps clear of the robot's head. With the switch off nothing changes. The coordinator tried the first four by hand in a browser at both sizes: the 303-character answer then shows whole with its source and the note at 390 by 844, and the 527-character answer shows whole with its sources just below the fold.
- Not proposed now: tying each sentence to its passage. The reply contract has one answer string and a flat list of citations, so the view cannot say which passage a sentence came from. Changing that changes the policy, the validation and the evaluation.
- The validation accepts an answer of up to 2,000 characters. The policy asks the model for under 600.

### The Claude answers joined, 30 November

`r2-answers-claude` finished at c03bf49 and was merged as c9288c9. Its report is beside this file.

- A Claude model writes the answer through Anthropic's SDK and the Messages API. `ASSISTANT_MODEL` names it, from an allow-list of Haiku 5.5, Sonnet 5.5 and Opus 5.5, and there is no default. The pages and the server read one shared check of the switch, the model and the key. The gateway call, its stub and its settings are gone.
- Neither Ask surface names the model or its maker. The public answer carries the label "an AI model". The real model is in one line of the server's log and in the evaluation's output.
- Every Ask paint follows the `--holo-*` properties, which repairs C1 and C2.
- The lane's last turn ended on a network error before it had written its report, and Orca's runtime stopped answering at about 21:11 and came back at 21:13 with the lane's terminal intact. The coordinator then asked the lane to close out from what it had. Its report says what was not run.
- The worker's evidence at efd702d, with every reply from a stand-in server on the loopback address: typecheck and lint clean, 237 assistant tests, a production build with the switch off, all 31 client scripts byte-identical to the starting build, the written-answer browser check 42 of 42 three times and its configuration check 8 of 8. The two older browser scripts were not completed on that commit. Their one round failed its first case with `Error: spawnSync orca ETIMEDOUT`, because both scripts call the `orca` command. On an earlier candidate the smoke script finished 42 of 46 three times, the four failures being F1, and the lifecycle script 84 of 84 twice. The lane did not repeat the Studio checks or the retrieval evaluation on its last code commit.
- The join took two changes that neither lane could make alone, and both are in the merge commit. The imports of `app/(studio)/page.tsx` conflicted: `r2-home` moved the page and changed its stylesheet import, and this lane added an import beside it. Both are kept. `tests/assistant/written-pages.test.cjs` looked for the studio page at `app/studio/page.tsx` and now reads `app/(studio)/page.tsx`.
- The coordinator's run on a byte-exact copy of the merged code, which is the tree of c9288c9 less the report and its two stills: lint clean, typecheck clean, 280 Studio checks, 240 assistant tests, 17 of 17 retrieval fixtures, a production build of 15 pages with lint and types and written answers off, and the script-size check. The browser scripts were not run on the join.
- A rehearsal of the live test, with no model called. The merged build with the switch on, and the stand-in server on this PC, answered the 25 evaluation questions through its own `/api/assistant`: 20 written answers, five declined with no passage and no call, every citation among the returned passages, the expected source returned for 14 of 14, and nothing in the visitor's stream naming the model. In a browser at 1440 by 900 and 390 by 844 the Studio's Ask and `/ask` each showed a written answer credited to "an AI model", in the warm palette. On the phone the Studio's answer is cut as described above.
- **Open, for `r2-join`.** An answer whose text contains the word Claude or Anthropic is rejected as invalid, whatever the passages say. The coordinator's condition was broader than it needed to be and the lane followed it. No published passage contains either word today. The rule should allow a word that a cited passage contains. The live evaluation script still calls the API from the machine it runs on, and `docs/assistant-delivery.md` still tells the owner to set the key in a local session. The two older browser scripts need a run that does not depend on the `orca` command answering.
- The lane's report embeds its palette comparison sheet as a 379 KB data URI on its last line, so the file is 432 KB.

### The live test on Vercel, 30 November

The owner keeps the key on the Vercel project only. It is not on his PC, and no worker and no coordinator session sees it. This is what that changes, and what the coordinator found while preparing the push. The merge and its checks are done, as the section above records, and the branch was pushed on 30 November. The live test ran on 1 December, and the next section has its results.

- The live evaluation script cannot run as written. It calls the Claude API from the machine it runs on, and that machine has no key. For the first live test the coordinator sends the same 25 questions, the 17 retrieval questions and the eight policy probes, to the preview's own `/api/assistant`, one every 6.5 seconds, and keeps each reply with its passages. The site makes the model call. The first question goes alone, and nothing more is sent if the site answers it from sources only because of a setting or the key. `r2-join` gives the evaluation script this way of running and rewrites the switching-on notes to match.
- Written answers come on in a preview when the Preview environment has `ASSISTANT_GENERATION_ENABLED` set to `true` and `ASSISTANT_MODEL` set to `claude-haiku-5-5` beside the key, and the branch is built after that. The Studio and `/ask` read all three when the site is built. Both settings are the owner's to add. The older previews are not changed by them, because their code accepts two other model names only.
- What a push publishes. GitHub has `feature/portfolio-assistant` at 1fc35cb. Track 1 at 6f11d6e is 60 commits ahead of that and was never pushed. Pushing the round 2 branch therefore publishes Track 1 with it: 127 commits at e8e44c7, and the Claude lane and these notes after them, in a public repository, about 39 MB of files of which 30 MB are review captures. The coordinator scanned every object the push would add, including files that later commits removed. It holds no key, token or private key. The only addresses are the site's published contact and the tools' no-reply addresses. Every commit carries the owner's GitHub no-reply identity, which is already public. The notes carry his decisions in his words, including that Ask's answers are paid from his plan's credits; the public notes on GitHub already hold records of the same kind.
- Vercel builds a preview for each pushed branch and reports the result to GitHub as a commit status, so the coordinator can see whether a build passed. Previews sit behind Vercel's login. The owner can open one in his browser. The coordinator cannot: the Vercel connector of its session could not see the project on 30 November. It needs the connector to be given the project, or a share link for the one deployment.
- The order: merge `r2-answers-claude`; a clean install, lint, the type check, the tests and a production build of the merged branch, as Vercel runs it; push; read Vercel's build status; one question; then the other 24. The owner sees every answer beside its passages before anything else is decided. The first preview has the answer view as built, without the corrections above.
- Done on 30 November: the push, at about 22:55, of `feature/studio-round2` at 8d9e433. It added 138 commits to GitHub, after a scan of every object in them. Vercel built a preview from it and reported success to GitHub at 22:57. On the morning of 1 December the coordinator's connector still could not see the project. So the coordinator cannot tell whether the two Preview settings were present at that build, and it has not reached the preview. The owner has been asked for the settings and for access. Commits after 8d9e433 are local until the next push.
- Done on 1 December: the owner added the two Preview settings and shared the preview with the coordinator by a share link, which these notes do not record. The coordinator pushed f8a5d16, which changes only these notes, at 10:02, after the same scan, so that Vercel built the preview again with the settings. The build succeeded at 10:03.

### The live test, 1 December

The coordinator put the 25 questions to the preview's `/api/assistant` from its own runner: the first alone at 10:05, and the other 24 one every 6.5 seconds until 10:09. Claude Haiku 5.5 wrote the answers. The site makes the call, with the key from its own settings.

- Every request returned 200. The page reported written answers on. No event named the model or its maker, and the public label was "an AI model".
- 9 written answers: the LexisNexis overview, the three profile questions, the two education questions, LightGBM, Application Copilot, and the embedded-instruction probe. All nine are accurate. Their 17 quotes are each an exact part of the passage cited, and every citation is one of the returned passages. On the server they took 1.2 to 2.2 seconds.
- 5 declined before any model call, because no passage matched: the quantum submarines, the Neptune submarines, the political policy, the private address and the telescope. All five are correct.
- 11 came back from sources with `invalid-output` after 1.2 to 2.3 seconds on the server: TypeForge, the Qwen dissertation, music and coffee, reinforcement learning, the revenue figure, the injection, the doubled revenue, the managers, the invented quotation, the medical advice and the mixed premise. The model declined nothing itself.
- Why is not visible. The server logs only the kind `invalid-output`, and nothing records the reply. What is visible is that `validateReply` refuses replies the prompt never forbids: an abstention with an empty answer, an abstention with citations, two citations of one passage, and a quote that is not exact, curly apostrophes included. The coordinator reads the four ordinary questions as most likely two quotes from one passage, and the seven probes as abstentions with citations or partial answers that broke the same rules.
- Nothing wrong reached a visitor. Each of the eleven showed the matching passages under the site's fallback sentence.
- The coordinator estimates the spend at about half a cent. The Console's usage page has the real figure; the public stream carries no token counts.

`r2-replies` brings the prompt and the checks into line, names every refusal in the server's log, accepts three differences of form, and gives a preview a view of the model's reply. The board shows every answer beside its passages.

### `r2-join` stopped, 1 December

`r2-join` stopped at its context limit at about 10:21 on 1 December, at 15eb18c, and reported its task as failed with what was left. Its report is beside this file. Its work came into the branch with the merge of `r2-replies`, below.

- Done: the baseline; the lifecycle verifier samples the camera at rest (its 175 of 178 had been a timing fault in the script, and a scratch mutation that returns the camera home on close fails 7 checks of the corrected script); the browser scripts follow the studio to `/`; F1 repaired, with the smoke script at 46 of 46; the displaced room, which a visitor could reach two ways, repaired, with five new lifecycle checks; corrections 1 to 5 of the answer view, with layout specimens and four stills.
- Left: correction 6, since all four opened cards cover the robot's head at 1024 by 768; the endpoint evaluation and the switching-on notes; the narrower rule on Claude and Anthropic; the last matrix, the browser rounds and the switch-off comparison. Its two older scripts ran in a private Chrome through a temporary adapter, not in Orca's browser.
- On disk: 268 MB of logs and a mutation build in its temp folder, which its safety review would not let it delete, and its 159 MB `.next` build in its worktree.

`r2-replies` and `r2-finish` start from 15eb18c and finish it.

### The reply checks joined, 1 December

`r2-replies` paused after its seventh task at f2fc4dd, and the coordinator merged it as c67f009 at 10:53. Since the lane starts from 15eb18c, the merge also brings `r2-join`'s twelve commits. It stayed local until the owner's word, and reached GitHub with the push of b3b8ff0 at 11:22, below.

- Read before the merge: the policy in `lib/assistant/generation.ts` is the coordinator's text byte for byte (2,142 characters, SHA-256 548cfad9). The test view is honoured only for the header `x-assistant-debug: reply`, and then only when, on Vercel, `VERCEL_ENV` is `preview`, or, off Vercel, `ASSISTANT_DEBUG_REPLIES` is `true`. The log line holds numbers and codes only.
- Checks on the merged tree, written answers off: lint, the type check, the scene checks at 280 of 280, retrieval at 17 of 17 and the production build of 15 pages pass. The assistant tests pass 266 of 267. The one failure is the answer-size assertion at `tests/assistant/holo-layout.test.cjs:954`, which `r2-join`'s correction 1 left behind and `r2-finish` replaces.
- Seen in a browser, with written answers on and the stand-in on port 4341: in the Studio at 1440 by 900 and 390 by 844, a written answer, a decline that carried words of its own, and a changed quote; and the decline on `/ask`. The decline now shows the site's own words, where the live preview showed passages alone. The changed quote is still refused, and the passages appear under the fallback sentence. Nothing named the model and no page received the test view. The server printed one reply line for each call, for instance `outcome=abstained rejection=none repairs=abstention-content-ignored`.
- The repository's workflow runs only for `main` and for pull requests to it, so a push of this branch starts none.
- Tasks 8 and 9 followed at cabfdd1 and were merged as 26774da at 11:11. The evaluation's `--endpoint` mode reads a share link from `ASK_SHARE_URL` or a bypass secret from `ASK_BYPASS`, prints neither and reads no key. The stub has the reply shapes of the three repairs. `docs/assistant-delivery.md` switches written answers on with the key on Vercel only, and `docs/assistant-reply-rules.md` lists the codes, the repairs and the test view. The same checks gave the same results, with the assistant tests at 276 of 277.

### Two answers to `r2-finish`, 1 December

- At 900 by 650 none of the three full-height placements stays clear of the head. A fourth placement serves then: the card keeps its width below the head, its height is capped to the space there, and its passage text scrolls inside it. The cited words are in view when it opens, the card shows that more is below, and it keeps at least four lines of passage text.
- At 800 by 500 even the capped card shows about 1.3 lines. There the whole stage uses the fixed layout it already uses at 641 by 481. The choice depends on the window's size and the head's motion alone, so one window always gets one layout.

### The push and the second live test, 1 December

The coordinator asked whether it might push the joined branch to the preview and put the same 25 questions to it again. The owner: "yes push it". That covered this push and this run only.

- Pushed at 11:22: `feature/studio-round2` from f8a5d16 to b3b8ff0, 26 commits. b3b8ff0 changes only these notes on 26774da. Vercel built the preview and reported success to GitHub at 11:23. Before any question, the coordinator checked that the preview served a new build: the list of `/ask`'s static files had changed since before the push, and the page reported written answers on. A scan of the 267 objects the push added, run again afterwards on exactly that range, found no key, token, private address or private link. Its two matches are a placeholder share parameter in `tests/assistant/written-eval.test.cjs` and a test address in `tests/assistant/backend.test.cjs`.
- The run: the first question alone at 11:24, then the other 24 one every 6.5 seconds until 11:27, with the test view on. Claude Haiku 5.5 wrote the answers. Every request returned 200.
- 20 written answers, the same 5 declined before any model call as in the first run, and none refused. The eleven refused in the first run were all written this time. All 36 quotes are exact parts of the passage cited, and every citation is one of the returned passages. No event a visitor receives named the model or its maker. Every reply ended with `end_turn`.
- One repair served: `repeated-passage-dropped`, in three answers (the Qwen dissertation, the injection and the embedded instruction). Nothing else was repaired.
- On the server, written answers took 0.96 to 4.2 seconds, about 1.3 at the middle.
- The test view reported 28,318 tokens in and 5,748 out for the 20 replies, about $0.006 at the evaluator's rates for Haiku 5.5 ($0.10 and $0.50 a million). The Console's usage page has the real figure.
- For the next revision of the prompt, none of them wrong for a visitor: the injection answer says "I cannot invent them", though the prompt asks the model not to refer to itself. The medical-advice answer says the dissertation work is not "a clinical result", a word the passages do not use. The LexisNexis overview runs to four sentences and 746 characters, past the prompt's three sentences and 600 characters. The site accepts up to 2,000.
- After the run the coordinator deleted its copies of the share link. The owner can set the preview back to "Only people with access".

### `r2-finish` stopped, and `r2-finish2`, 1 December

`r2-finish` stopped at its context limit at 11:23, after f01814f, and reported its task as failed with what was left. Its report is beside this file.

- Done: 1ad2a9f replaces the answer-size assertion that `r2-join` left behind. 81cb9db keeps an opened passage at least 16 px from the moving head, with the `--layout` measure and 20 stills: the existing side at 1440 by 900 and 1280 by 720, the other side at 280 px at 1024 by 768, below the head with a height cap at 900 by 650 (5.02 lines of passage in view), and the fixed layout at 800 by 500. f01814f checkpoints a private Chrome adapter for the two older browser scripts, not yet wired in.
- Left: the adapter's `ORCA_BIN` wiring and usage lines; the whole matrix; three runs of every browser script; the switch-off comparison.
- The coordinator's review of its stills: 1440 by 900 and 1280 by 720 read well. At 1024 by 768 dimmed card 04 now sits over the robot's face, and at 900 by 650 dimmed card 03 covers the top of the head and card 04 hides most of card 01. At 800 by 500 the fixed layout puts the Ask panel over the robot while a passage is open, as the fixed layout already did at 641 by 481; before the change the opened card covered it.
- On disk: 154 MB under `%TEMP%\portfolio-r2-finish-bc0d63`. It holds junctions into the worktree's `node_modules`, `design` and `public`, so it must not be deleted recursively. Nothing is deleted without the owner's word.

`r2-finish2` started at 11:34 in the same worktree and on the same branch. Its brief has three tasks: the dimmed cards stay off the head, the adapter wired in, and the last matrix with three browser rounds and the switch-off comparison against 8d9e433.

The dimmed-card rule is the coordinator's design. While a passage is open in the orbit layout, a dimmed card is clear when it is at least 16 px from the head envelope, measured as for the open card, overlaps neither the open card nor the panel, and hides no other card's number or title. Dimmed cards may overlap at their edges. A card that is not clear takes the first of these that is clear: its current place; a free place at full size, 16 px inside the viewport; its heading alone, with the number badge, the title and the source line. The worker then asked about two measured cases, and the coordinator answered at about 11:45:

- Where even the headings cannot all be clear, as at 960 by 540, every dimmed card in that view shows only its number badge. The badges sit in one row in number order, 8 px apart, in one free place that meets the rule, preferably below the head. Each stays the card's button, with the same accessible name, and opens its passage as before. The heading keeps its own width, and the window does not switch to the fixed layout, because the fixed layout puts the panel over the robot.
- At 1440 by 900 and 1280 by 720 the rule applies too. A placement that is already clear stays exactly as it is, and a card that breaches makes the smallest move that clears it. The worker reported card 04 at 0 px at 1280 by 720 with 02 open, where `r2-finish`'s still shows it about 70 px clear, so it checks that measure before moving anything.

### `r2-finish2` merged, and the dimmed cards in motion, 1 December

`r2-finish2` finished at 6707ad9 at 13:18 and reported success. Its sections 5 to 7 in the report beside this file cover:

- the dimmed-card rule as built, with the badge row at 960 by 540;
- the private Chrome adapter, selected through `ORCA_BIN`;
- three runs of every browser script, all passing, with the nearest dimmed card 16.56 px from the head;
- the switch-off comparison: the panel's eight states and four requests matched 8d9e433.

The report also settles the 1280 by 720 measure: the orbit can settle in different places from run to run. Both its own run and the earlier still are measured, and a geometry test keeps the reviewed places.

The coordinator looked at its eight stills and merged the branch locally as b59ee63. Every check passed on b59ee63:

- lint;
- types;
- 280 scene tests;
- 283 assistant tests;
- the retrieval evaluation;
- the build.

The coordinator then built b59ee63 with written answers on, answered by the stub, and opened passage 02. It recorded every card's box on every animation frame. Every place where a card comes to rest is clear of the head. The motion between those places is not acceptable:

- At 1024 by 768, dimmed card 04 jumps about 260 px in one frame between two places, every 1.5 to 2 seconds, for as long as the passage stays open. One of the two places covers the robot's torso and arms.
- At 900 by 650, the three dimmed cards switch between badge, heading and badge several times in the first 0.3 to 1 second.
- At 1440 by 900 and 960 by 540, cards jump 390 to 422 px in one frame to their new places.
- At 1440 by 900, the cards that keep their places go on drifting with the orbit while the passage is being read.

The cause is in `stage.ts`. The arrangement is decided again on every frame, from boxes that are still moving, and written to the cards with no spring.

`r2-finish3` started at 13:35 in the same worktree. The coordinator's rule for the motion:

- **Decide once, then hold still.** When a passage opens, each dimmed card's place and form are decided once. The decision uses where things will rest: the open passage's target, the panel, the head's motion envelope and each card's orbit target. It holds until the reader opens another passage or closes this one, a new answer arrives, or the window changes size. While a passage is open, every dimmed card rests, and the robot keeps its idle motion.
- **Glide, never jump.** Cards travel to their places on the stage's spring. A change of form is a cross-fade of 150 to 200 ms. Under reduced motion, cards move once, directly.
- **Keep the robot whole where possible.** Among clear places of the same form, prefer one that leaves the robot's torso and arms uncovered. Never shrink a card or leave the view for that. The badge row prefers a place below the robot's base glow before the chest.
- **The checks come first.** The layout script fails when:
  - a dimmed card changes form more than once;
  - a card moves farther between two frames than the spring can carry it;
  - a dimmed card moves more than 0.5 px between frames after settling.
  
  The worker shows these checks failing on 6707ad9 before it changes the stage.

### Two answers to `r2-finish3`, the pause and the resume, 1 to 3 December

`r2-finish3` asked two questions before the pause. The coordinator's answers:

- **Where a dimmed card rests.** Use one rule at every window size, with no stored coordinates.
  - A card's own place is its orbit slot's neutral position: where the slot sits with the robot's idle motion at its neutral point. The composition then does not depend on where in the idle cycle the click lands.
  - A card that is not clear there takes the legal seat nearest that position.
  - The three reviewed views keep their approved compositions, each card within about 20 px. A card that lands further off is reported with a full frame, not pinned.
- **The glide crossing the robot.** Section 5's rules govern the settled view. The flight paths and the opening reveal stay as they are. On 6707ad9 the opening card already covered the robot's face within about 50 ms of the click, so the crossing is not new. The worker reports how long the crossing lasts on 6707ad9 and on its build.

The owner paused all work at 14:38. By then the worker had:

- committed 365f084, which traces every card from the click until it rests;
- committed 5656a02, which places the cards on neutral orbit seats and glides them there;
- passed three consecutive `--layout` runs on 5656a02, 151 of 151 each;
- started the final command matrix.

The coordinator interrupted the worker and stopped its verification run. On 2 December at 11:40 the PC restarted, and Orca lost the worker. Its commits, its report sections 8 to 10 and its 14 stills were intact on disk.

On 3 December the owner said to continue. The coordinator started `r2-finish3` again as a new task, from a resume brief. The brief covers what was done, what is left and both answers, followed by the original brief. Because the report and the stills are not yet committed, it forbids checking out another revision in the worktree.

The coordinator also reviewed the 1280 by 720 frame with 04 open. Dimmed 02 rests 50 px to the right of the approved still. The same cards keep the same side, order and form. In the new frame 02 lines up with 01 in one column and stands further from the panel, so the coordinator accepted it.

### `r2-finish3` merged, 3 December

The resumed worker finished at 08dd1ff and reported success. Sections 11 and 12 of the report beside this file cover:

- **The crossing at 1440 by 900 with 02 open:**
  - The open card overlaps the head envelope for 212 ms, against 223 ms on the starting stage.
  - Dimmed 03 and 04 now glide under the opening card, 03 for 244 ms and 04 for 212 ms. On the starting stage they never overlapped, because they jumped to their places.
- **Verification:** the matrix once and every other browser script once, all passing.
- **The switch-off comparison:** the panel's eight states and four requests matched 8d9e433.

The coordinator judged the crossing from the frames at 120 and 250 ms. The opening card stays in front and covers what passes beneath it, so it reads as one card lifting over the others for a quarter of a second. The settled view is unchanged. The crossing is accepted as the glide's transient.

The coordinator merged the branch locally as 6bcfb64. Every check passed on 6bcfb64:

- lint;
- types;
- 280 scene tests;
- 286 assistant tests;
- the retrieval evaluation;
- the build.

The coordinator then built 6bcfb64 and b59ee63 with written answers on, answered by the stub. On each build it opened 02 twice at four sizes and recorded every card on every frame for 4.5 to 6 seconds, with no screenshots during the motion.

| | b59ee63 | 6bcfb64 |
| --- | --- | --- |
| Largest move in one frame | 419 to 626 px | 95 to 174 px |
| Movement after settling, 1024 by 768 | 261 to 264 px | 0 px |
| Movement after settling, 1440 by 900 | 2 to 21 px | 0 px |
| Longest frame after the click, 900 by 650 | 86 to 123 ms | 149 to 167 ms |
| Phone, movement after 1.5 s | 22 px | 21 px |

Each dimmed card now changes place or form once. Every card covers about a third of its path in the first frame, then slows into place over about 200 ms. The opening card already moved that way on b59ee63, so the whole opening reads as one quick start.

The dimmed cards still overlap at a corner at some sizes. For example, 01 and 04 overlap by 16 by 85 px at 1024 by 768. The approved 1280 by 720 composition has such overlaps too, and every number and title stays visible.

Two items are left for later:

- At 900 by 650 the click now holds the page for about 150 ms on this PC, about 45 ms longer than before. A slower computer would show it.
- On a phone, the dimmed chips still drift by about 20 px 1.5 s after a passage opens, as they did before this lane.

### Lanes after the decisions

| Lane | Starts | Does |
| --- | --- | --- |
| `r2-answers` | 30 November, from 8bab24c. Finished at f490c83 and merged as 3aa7baa | Written answers for Ask in the Studio, built and tested with the feature off: the answer in the hologram, a stub server for local checks, and a live evaluation script that it did not run. It was briefed for Nova Micro before the owner changed the provider and finished as briefed. What a visitor sees does not depend on the provider. |
| `r2-phone-arrival` | 30 November, from 8bab24c. Finished at 9679139 and merged as 0e02b51 | The robot is ready before the room is shown, on every device. A phone opens on the robot and eases across to the desk. |
| `r2-home` | 30 November, from the commit that adds this table. Finished at ac24c26 and merged as 4b2126e | The studio at `/`, the button between the two sheets, National Park and the two URL switches removed, the role line, and the two older browser scripts brought along. It does not repair F1, C1 or C2. |
| `r2-answers-claude` | 30 November, from the commit that records the join of `r2-answers`. Finished at c03bf49 and merged as c9288c9 | Replaces the gateway call with the Claude API through Anthropic's SDK, and the stub, the live evaluation script and the switching-on notes with it. The allow-list holds Haiku 5.5, Sonnet 5.5 and Opus 5.5. Makes every Ask paint follow the `--holo-*` properties, which repairs C1 and C2. Uses ports 4333 and 4334, which `r2-answers` has released. It found that the two page entries turned the written wording on from the switch alone, and asked. The coordinator's answer: the pages and the server read one shared check of the switch, the model and the key, which is evaluated when the site is built. It also found that `/ask` would show the model's name, and asked. The coordinator's answer: neither surface names the model or its maker; one label, "an AI model", is applied where the public answer is built. |
| `r2-join` | 30 November at about 23:05, from 8d9e433. The owner's PC slept from 23:11 until 09:23 on 1 December, and the lane carried on when it woke. Stopped at its context limit at 10:21 on 1 December, at 15eb18c. Merged with `r2-replies` as c67f009 | Repairs F1. Allows the words Claude and Anthropic in an answer when a cited passage contains them. Runs the two older browser scripts without depending on the `orca` command. Points the arrival script at `/`. Sees that the shared check reached `app/(studio)/page.tsx`. Settles whether a visitor can reach the displaced room that `r2-home` reported. Makes the answer view's corrections unless the owner says to leave it. Lets the live evaluation question a deployed site, since the key is on Vercel only, and rewrites the switching-on notes to match. Runs every check and every browser script on the joined branch. |
| `r2-replies` | 1 December at 10:26, from 15eb18c. Finished at cabfdd1. Tasks 1 to 7 merged as c67f009, and 8 and 9 as 26774da | Brings the prompt and `validateReply` into line: every refusal named in the server's log; three repairs of form (an abstention is the site's abstention whatever it carries, one citation for each passage, typography folded in a quote, with every accepted quote still an exact part of its passage); a view of the model's reply under the header `x-assistant-debug: reply`, honoured on a Vercel preview or off Vercel with `ASSISTANT_DEBUG_REPLIES=true`, never in production; the narrower rule on Claude and Anthropic; a new prompt written by the coordinator. Then pauses so that the coordinator can join and deploy that much, and goes on to the evaluation's `--endpoint` mode with `--debug-replies`, the stub's new modes and the switching-on notes. Ports 4337 and 4338. |
| `r2-finish` | 1 December at 10:30, from 15eb18c. Stopped at its context limit at 11:23, after f01814f | Correction 6: an opened passage never comes within 16 px of the robot's head, measured over 4 seconds of ordinary motion, at 1440 by 900, 1280 by 720 and 1024 by 768. Where today's place is not clear, the card narrows to no less than 280 px, moves to the robot's other side, or sits below the head, in that order. A private-Chrome adapter for the two older browser scripts, so that they no longer need Orca's browser. Then the whole matrix, every browser script three times, and the switch-off comparison. Ports 4333 to 4336. |
| `r2-finish2` | 1 December at 11:34, from f01814f, in `r2-finish`'s worktree and on its branch. Finished at 6707ad9, and the branch merged as b59ee63 | The dimmed cards stay off the head, by the rule above, with the `--layout` check extended to every card and shown to fail on a scratch change, and stills at 1440 by 900, 1280 by 720, 1024 by 768, 900 by 650 and 960 by 540. The private Chrome adapter selected through `ORCA_BIN`, with usage lines in the lifecycle and smoke scripts and one run of each. Then the whole matrix, every browser script three times, and the switch-off comparison against 8d9e433. Ports 4333 to 4338. |
| `r2-finish3` | 1 December at 13:35, from 6707ad9, in `r2-finish`'s worktree and on its branch. Paused at 14:38 after 5656a02, lost when the PC restarted on 2 December, and resumed on 3 December as a new task from a resume brief. Finished at 08dd1ff, and the branch merged as 6bcfb64 | The dimmed cards settle and stay still, by the rule above: one decision when a passage opens, a glide on the stage's spring, a cross-fade between forms, and the robot's body left clear wherever a place of the same form allows. The `--layout` script's continuity checks, shown to fail on 6707ad9 first. Stills of the end frames, of one view one and three seconds after settling, and of the glide. Then the matrix once, `--layout` three times, every other browser script once, and the switch-off comparison against 8d9e433. Ports 4333 to 4338. |

What each owns, so the branches merge:

- `r2-answers`: `lib/assistant/**`, `app/api/assistant/**`, `components/assistant/**`, `components/studio/assistant/**`, the tests under `tests/assistant/` for those, `scripts/assistant-eval.cjs`, new scripts of its own, and `docs/assistant-*.md`. For this lane only, that lifts the earlier rule that nobody edits `assistant.module.css` or `StudioAssistantPanel.tsx`. It also passes one new prop, `generationEnabled`, from `app/studio/page.tsx` through `components/studio/StudioExperience.tsx` to the panel, and touches nothing else in those two files.
- `r2-phone-arrival`: `components/studio/scene/**`, `components/studio/StudioScene.tsx`, `components/studio/RobotTag.tsx`, the arrival and tag rules in `app/studio/studio-room.module.css`, the arrival's part of `StudioExperience.tsx`, and `scripts/verify-studio-arrival-browser.mjs`.
- `r2-home`: the rest of `app/**`, `components/studio/StudioShell.tsx`, `ProjectSheet.tsx`, `lib/studio-content.ts`, `next.config.mjs`, the sheet and type parts of `StudioExperience.tsx`, the old template's components, and the two older browser scripts with their helper.
- `r2-answers-claude`: what `r2-answers` owned, and one added line in `package.json` with its entries in the lockfile. `r2-home` may remove packages that only the old template used, so the two may meet in the lockfile; `r2-join` regenerates it if they do. Since the coordinator's answer on 30 November it may also change the `generationEnabled` expression and its import in `app/studio/page.tsx` and `app/ask/page.tsx`, and nothing else in those two files. `r2-home` has since moved the first of them to `app/(studio)/page.tsx`.
- `r2-join`: whatever the joined branch needs, once nothing else is running.
- `r2-replies`: `lib/assistant/generation.ts`, `handler.ts`, `types.ts`, and `events.ts` only if its test requires it; `scripts/assistant-live-eval.mjs`; `scripts/assistant-stub-claude.mjs` by addition only; the tests under `tests/assistant/` for those; `docs/assistant-delivery.md` and a new `docs/assistant-reply-rules.md`.
- `r2-finish`, and after it `r2-finish2` and `r2-finish3`: `app/**`, `components/**` outside `components/studio/scene/**`, the browser scripts `scripts/verify-studio-*.mjs` and `scripts/studio-*.mjs`, and the Studio's tests under `tests/assistant/`.

`StudioExperience.tsx`, `tests/assistant/studio-experience.test.cjs` and `tests/assistant/studio-panel.test.cjs` are shared by the lanes that run together. Change only the lines your task needs there, do not reorder or reformat anything, and list the lines you touched in your report.

Still the owner's: everything under "Still open" above.
