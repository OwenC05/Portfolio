# Studio direction, round 2

29 November 2026. Branch `feature/studio-round2`, cut from `feature/portfolio-assistant` at 6f11d6e. This file records what the owner decided, what is still open, and how the engineering is split. Every lane reads it before starting.

## What the owner decided

All on 29 November 2026, in conversation with the coordinator. Quotes are his words.

- The studio is "heading in the right direction". He asked for three things: the robot "slightly less realistic" with "a slight warm glow around it" that shows it can be clicked; an arrival that tells a visitor what the place is and what to do; and a better interface around the 3D area.
- Shown three robot treatments, he picked the cartoon one: "i like the toon version".
- He then asked to "remove that ring at the bottom of the robot" and to make "all its body parts move in sync, but individually".
- He said the project sheet "looks weird and not very nice" and asked for other ideas. Shown three, he said "beside the screen and on the screen look good". The third, a full case study page, is not carried forward.
- He asked for all non-design work to be built by Codex workers in parallel, while the look is still discussed with the coordinator.
- Later the same day: now "that everything is warm, when talking to the assistant, we should have the same warm glow for all of that". The Ask hologram, its threads, its cards and the chat are therefore moving from cyan to the warm glow. The coordinator is designing that palette; it is not in the import, and no lane changes a colour for it.

## Still open

These are the owner's choices. Build so that each is one small change, and do not settle any of them in code.

- How the two sheets live together. Until he chooses, "Beside the screen" (`rail`) is the default and "On the screen" (`screen`) is selectable.
- The warm palette for Ask, and how the robot's glow behaves while Ask is open.
- The type pair. Besley with Hanken Grotesk is the working default; National Park for everything is the alternative he has seen.
- Whether `/studio` becomes the home page.
- The words. The lede sentence is his, from About. The role line "Software engineering and applied AI" and the sentence "This is my studio. Open a screen to read a project, or ask the robot about my work." are the coordinator's drafts.
- The amounts: motion sizes, glow strength, arrival timing, dim levels. The values in the code are the ones he saw, except the arrival move, which he has seen only as stills. Keep them as named constants.

## The direction, as behaviour

**Robot look.** Flat cartoon shading in bands, a dark outline, lamp-coloured eyes. No ring.

**Ring.** The brass tray ring, its projector ring and curtain, and the light shards on it are gone from the picture. The tray node stays as the hologram's anchor and holds its rest pose. Answer cards and their light threads start at the tip of the body. In the import a small cyan light sits at that tip only while Ask is open; its colour will change with the Ask palette.

**Motion.** One beat of 3.5 s. The head leads; the body follows about 0.31 s later; the hands follow 0.58 s and 0.70 s after the head, a little apart from each other; the ribbon comes last, one wave a beat. The slow turn and lean take exactly two beats. Follow-through springs let the body trail a hop or a bow, and the hands trail the body. While Ask is open each part keeps 40% of its own motion, so the answer cards hold still. With reduced motion nothing moves, exactly as before. The eyes keep looking around in their own time.

**Glow.** A soft warm halo behind the robot and a warm edge on its outline. It breathes once a beat, brightest as the head reaches the top, and rises when the visitor points at the robot or its tag. It holds still under reduced motion. It lives on the robot's own render layer so the cached room is not redrawn.

**Arrival.** No splash screen and no Enter button. At once: the name, one sentence and the section links, as plain HTML that reads before the room exists and when it cannot start. Then the room fades up while the view eases in from the left. Settled: the view rests on the desk, the robot turns to the visitor and its tag appears. It plays once per visit; coming back from a project or from Ask goes straight to the settled view. With reduced motion the room appears in place.

**Interface around the room.** No plates. The name is set large on the dark wall with the role and two sentences under it; the second sentence and the drag hint step back after the visitor's first move. Sections are three text links. Projects are one line of three links. The look controls are quiet icons. Ask belongs to the robot: a tag pinned under it, and on a phone a full-width button whenever the robot is out of shot.

**Project sheet.** One native dialog, as today. "Beside the screen": a reading rail docked on the right in the room's own dark; the camera turns to the monitor that was picked and holds it in the open part of the room; previous and next move to the neighbouring project and the camera follows; under `SHEET_STACK_QUERY` (`lib/studio-layout.ts`) the rail becomes a bottom sheet and the monitor sits in the strip above it. "On the screen": the monitor brought forward as a wide two-pane panel while the room dims and the camera leans in. Both add a diagram of the project drawn from words already in its text, the three facts at reading size, "Project 1 of 3" with previous and next, the repository link as a button, and no box around the title. While either sheet is open the room's own text and controls fade out.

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
