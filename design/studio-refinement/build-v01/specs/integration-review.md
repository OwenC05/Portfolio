# Track 1 integration review

This task is for one Claude worker, Opus 5.5 at high effort. Root dispatched it on 20 November 2026 for run `run_7418c9031680`.

You review the code only. You don't fix anything, and you don't judge the look: root checks that separately, with captures.

## What you're reviewing

Branch `feature/portfolio-assistant` merges the four Track 1 lanes:

- **night** (1a2ee82): night lighting, LED strips and textures;
- **motion** (bc62a85): the living robot, its rig and envelope, the hologram cards and the tray projector;
- **ui** (37cde15): the hologram chat window and the orbiting source cards;
- **render** (c0118ac): the cached room, the live layer, the bloom and grade chain, the assistant framing and the loop.

After the merges come three more commits:

- 7e14c47 re-aims the framing at the living robot's head;
- 31843a2 updates the render tests for the living robot;
- 59b0f9c makes CI run all nine scene and robot suites.

Review `git diff 9f0d725..HEAD`, limited to `app/`, `components/`, `lib/` and `.github/`.

Read these first:

- the Track 1 part of `design/studio-refinement/plan-v01.md`;
- the four lane specs in `design/studio-refinement/build-v01/specs/`;
- each lane's README in `design/studio-refinement/build-v01/<lane>/README.md`. These list the known gaps; don't report a gap that is already listed unless it's worse than the README says.

## What to look for, most important first

1. **Bugs at the seams between lanes.** Each lane was tested on its own branch, so look hardest where they now meet:
   - the robot's `advance()` and the render loop (continuous or on demand, suspension, reduced motion);
   - layer 1 membership for robot children added later (cards, shards, the projector);
   - the UI's hologram stage against the scene's anchor projection: card positions, visibility, resize, phone layout;
   - opening and closing the panel against the camera framing and the room dim;
   - night lights and emissives against the tone mapping, the bloom threshold and the direct fallback path.
2. **Lifecycle.** Check disposal of render targets, materials and geometries, event listeners, `requestAnimationFrame`, `ResizeObserver`, and WebGL context loss and restore. Check that a remount, or leaving and returning to `/studio`, leaks nothing.
3. **Accessibility.** Check:
   - reduced motion, in both the CSS and the JS paths;
   - keyboard focus and Escape in the chat window;
   - screen-reader semantics for the hologram windows and the source cards;
   - text contrast of the chat over the dark room.
4. **The frame loop.** Look for per-frame allocations, shader recompiles, layout reads inside the loop, unbounded work, and the handling of DPR changes.
5. **Tests.** Flag tests that pass without proving what their names say: stubs that hide the behaviour, assertions that can't fail, or timing tests that will flake.

Out of scope: Studio v2 assets, the M4 pipeline and the Blender tooling.

## How to check

- Back each finding with a reproduction where you can: a short failing test or node script under your scratch directory (don't commit it), or the exact sequence of calls. Otherwise, state the reasoning and mark the finding as unverified.
- Run node test files one at a time.
- Don't start dev servers or browsers. The machine is short on memory, and another worker is using the browser.

## Deliverable

Write a new file, `design/studio-refinement/build-v01/integration-review.md`. Rank the findings, most severe first. For each finding, give:

- the severity: blocker, important or minor;
- the location, as `file:line`;
- the failure scenario: the inputs or state, and what goes wrong;
- whether you verified it (and how) or reasoned it;
- a suggested fix in one or two lines.

End with a short list of what you checked and found sound.

## Rules

- Don't modify existing files. Commit only the review file, on your branch.
- Don't push, merge or switch branches.
- Use this commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Finish with `worker_done`, giving:
  - your model and effort;
  - the commit SHA;
  - the number of findings at each severity;
  - the top five findings, one line each.
