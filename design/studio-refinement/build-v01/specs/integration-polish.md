# Track 1 integration polish

This task is for one Claude worker, Opus 5.5 at high effort. Root dispatched it on 20 November 2026 for run `run_7418c9031680`. Later, root may also send you fixes from the integration review (`specs/integration-review.md`), which is running separately.

## Context

`feature/portfolio-assistant` at b86071f merges the four Track 1 lanes (night, motion, ui, render) and passes every check. Root captured the integrated production build with the render lane's `design/studio-refinement/build-v01/render/method/capture.mjs`. Those "before" captures are in `C:\Users\Owenc\.claude\jobs\a66060f9\tmp\int-captures\`. Look at these first:

- `int-desktop-ask.png`
- `int-phone-ask.png`
- `int-desktop-idle.png`
- `int-phone-idle.png`
- `int-desktop-ask-robot-crop.png`

The night look, the robot and the hologram chat read as intended. Fix these four things.

## Fixes

1. **Tethers cross the robot.**
   - **Where:** `components/studio/assistant/holo/`.
   - **Problem:** In Ask, the tethers to the cards above the robot run straight up from the tray, through the robot's body and face. On desktop that's cards 02 and 03; on phone, 01 and 02. They pass over the eyes, which makes the robot look cross-eyed.
   - **Fix:** Route the tethers so that none crosses the robot's head or body on screen. Either arc around the robot's projected silhouette, or pass behind it, faded or masked inside its projected bounds.
   - **Keep:** The side tethers, which follow the tray rim, already look right. Keep the cards' current positions, their animation and reduced-motion behaviour, and their accessibility semantics.
2. **The loop renders an off-screen robot.**
   - **Where:** `components/studio/scene/controller.ts` and, if it needs to, the render pipeline.
   - **Problem:** In the phone idle view at the default yaw, the robot is outside the camera frustum. Even so, the loop stays continuous, drawing 11 calls and 11 triangles every frame: the post chain over a cached room. That wastes phone battery.
   - **Fix:** While the robot's bounds are outside the frustum and nothing else animates, render on demand. When it comes back into view, continue. Camera moves already request frames. Robot motion is time-based, so it should pick up seamlessly.
   - **Tests:** Update the R-tests to prove continuous rendering with the robot in view, on demand with it out of view, and the transition both ways.
3. **The shelf strip blows out to white.**
   - **Where:** `components/studio/scene/build-studio.ts`, the night practicals.
   - **Problem:** In the desktop idle view, the horizontal light bar at the top of the frame, just right of the name card, renders pure white. The warm LED colour multiplied by 3.2 saturates through ACES.
   - **Fix:** Make it read warm amber, like the desk's back-edge strip, while staying above the bloom threshold of 1.0. Don't dim the desk strip. Give the shelf its own material if needed.
4. **The projector reads as a solid.**
   - **Where:** `components/studio/scene/robot/cards.ts`.
   - **Problem:** In Ask, the tray projector looks like a pale, frosted cylinder rather than light.
   - **Fix:** Make it read as a beam, with a steeper fade towards the top so the upper part is mostly transparent. Keep it tone-mapped, as render asked, and within the motion caps. Check that it still blooms when presenting.

Don't change the `LOOK` post values in `render/look.ts`. Root tunes those after seeing your captures.

## Verify

1. Build, run `next start -p 4216`, then run `node design/studio-refinement/build-v01/render/method/capture.mjs <out> after 4216`.
2. Compare your captures with root's "before" set.
3. Commit the "after" captures as JPEGs in `design/studio-refinement/build-v01/integration/captures/`, with a short README listing what changed in each.
4. Run all nine scene and robot suites:
   - `verify-controller`, `verify-pilot`, `verify-full-kit`, `verify-render` and `verify-types`;
   - `robot/verify-robot`, `robot/verify-cleanup`, `robot/verify-motion` and `robot/verify-envelope`.
5. Also run `typecheck`, `test:assistant`, `eval:assistant`, `lint` and `build -- --no-lint`.

## Rules

- **Memory.** The machine is short on memory, and a reviewer and a critic are running. Run one server and one browser at a time, on port 4216, and stop both when you finish.
- **Git.** Commit on your branch. Don't push, merge or switch branches. Don't make formatting-only diffs. Use this commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Report.** Finish with `worker_done`, giving:
  - your commits;
  - what changed for each fix, and what proves it;
  - the check results;
  - anything left over.
