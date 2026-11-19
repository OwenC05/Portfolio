# Lane spec: motion (robot motion system)

## You are

One of four parallel Claude workers on Track 1 of the Studio refinement for Owen's portfolio site (Next.js 15 App Router, React 19, TypeScript, Three.js 0.187). The other lanes work at the same time on separate branches, and the coordinator merges them.

## Goal

Make the robot feel alive:
- continuous idle motion while it is visible;
- expressive beats tied to the assistant's real state;
- pointer gaze;
- spring-based movement.

Reduced motion keeps it still. Everything stays transform-only and cheap.

## Read first

1. `design/studio-refinement/plan-v01.md`: decisions, palette, architecture, contracts, lane ownership and budgets. It is authoritative for this work.
2. The north-star frames in `design/studio-refinement/direction-v01/`:
   - `07-north-star-night-cyan.jpg` (desktop);
   - `08-north-star-phone-night-cyan.jpg` (phone);
   - `03-assistant-searching-amber.jpg` (the searching beat; build it in cyan);
   - `02-room-b-night-studio.jpg` (room mood).

   The README there lists artefacts that are not targets.
3. `CONTRIBUTING.md`, for checks and evidence norms.
4. `design/assistant/robot/` for the robot's design history. In particular, read the poses and the placement notes.

## Workspace and Git rules

- **Branch.** You are in your own Orca child worktree, on your own branch, created from the coordinator's contract checkpoint on `feature/portfolio-assistant` (`git log -1` shows it).
  - Commit finished work on this branch in focused commits (`feat:`, `fix:`, `test:`, `docs:`).
  - Never push, merge, switch branches or touch other worktrees. `C:\Users\Owenc\orca\Portfolio-assistant` belongs to the coordinator, and `C:\Users\Owenc\orca\Portfolio` to Owen's Studio v2 work.
- **Setup.** Orca runs `npm install` as the worktree's setup step, in parallel with you. Wait for it to finish before running checks.
  - If `package-lock.json` changes, restore it with `git checkout -- package-lock.json`.
  - Add no npm dependencies.
- **Ownership.** Edit only the files your lane owns. If you need a change in another lane's file, don't make it; describe it in your report, or ask the coordinator with Orca's `ask` command if it blocks you.
- **Contract.** Keep the contract signatures in `lib/studio-anchors.ts`, in `lib/studio-contract.ts` (`assistantAnchors`) and in `components/studio/scene/robot/types.ts` (`setPointer`, `readAnchors`). Ask before changing them.
- **Privacy.** Don't send screenshots or repository content to external services.
- **Assistant backend.** Generation stays disabled. Don't change retrieval or backend code.

## Shared constraints

- Reduced motion means no continuous motion.
- Keep keyboard, focus and screen-reader behaviour.
- Render on demand when nothing moves, and suspend when the tab is hidden or the canvas is out of view.
- A robot failure must never break the room.
- Budgets:

  | Limit | Value |
  |---|---|
  | Draw calls | 200 or fewer |
  | Triangles | 200,000 or fewer |
  | Shadow-casting lights | Exactly one |
  | Encoded scene JS and assets | 2,500,000 bytes or fewer |

## You own

- In `components/studio/scene/robot/`:
  - `presentation.ts`;
  - `cards.ts`;
  - `types.ts` (keep the contract signatures);
  - `test-support.mjs`;
  - `verify-robot.mjs`, if present;
  - new `motion/**`;
  - new `verify-motion.mjs`.
- The robot-specific test blocks in `components/studio/scene/verify-controller.mjs`, only where your behaviour intentionally changes what they expect.
- `design/studio-refinement/build-v01/motion/**`

## Do not edit

- `controller.ts` and `render/**`
- `build-studio.ts` and `textures.ts`
- `app/**`, `components/studio/assistant/**`, `components/studio/StudioExperience.tsx` and `lib/**`
- These files, because they are hash-validated or policy-validated:
  - the GLB `public/studio/assistant-apprentice-v03.glb`;
  - `robot/runtime-profile.json`;
  - the validation in `robot/load-robot.ts`.

## Build

### 1. Motion core

Put it in `robot/motion/`.
- Use damped springs for vectors and rotations.
- Use seeded, deterministic noise for blinks and saccades, so tests are reproducible.
- Allocate nothing per frame.

### 2. Idle life

Idle life runs whenever the robot is visible, with the panel open or closed, unless reduced motion is on.

| Motion | Target |
|---|---|
| Hover bob | About ±0.03 world units (the room is two units per metre), period near 3.5 s |
| Sway | Roll about ±2.5°, yaw about ±4°, period about 6–7 s |
| Tray | Trails the body slightly |
| Mittens | Drift |
| Bookmark ribbon (`APA_bookmark_ribbon`) | Flutters |
| Blinks | Every 2.5–6 s, about 140 ms, using the eye and lid nodes |
| Pupils | Slow idle saccades when there is no pointer |

### 3. Pointer gaze

Gaze comes in through `setPointer(ndc)`.
- The head turns toward the pointer, clamped to about ±14° yaw and ±9° pitch. The pupils lead the head.
- `null` returns the robot to its idle gaze.
- Clamp out-of-range input.
- Ignore the pointer under reduced motion.

### 4. Beats from `apply(input)`

Read `lib/assistant/run-state.ts` for `PresentationSnapshot`. Use the profile poses as spring targets and layer procedural motion on top.

| Beat | Trigger | Motion |
|---|---|---|
| Summoned | The panel opens | A small hop into attention |
| Thinking | `run.phase` is requesting or retrieving | Head tilts, eyes look up and to one side, the tray projector pulses |
| Presenting | Hits arrive | Tray tilts toward the camera, mittens open (existing `sources` pose as the base) |
| No-match | No results | Shrug (existing `no-match` pose) plus two small head shakes |
| Goodbye | The panel closes | A bow, then neutral (existing `dismissal` pose as the base) |
| Selection | A source is selected | A nod toward the selected source |

### 5. Tray projector (replaces the four cream cards in `cards.ts`)

- **Ring.** An additive emissive ring or disc just above the tray, in `holo-core` `#7FF3FF`.
  - It must be bright enough to exceed the bloom threshold (about 1.0 linear), so that it glows once bloom lands.
  - It is faint when idle, pulses while thinking, and is bright and steady while presenting.
- **Shards.** Four small light shards that rise from the tray and fade when hits arrive. They are the cue that the HTML cards continue the motion.
- **Keep the `cards` semantics.** Keep the `RobotPresentation.cards` semantics that the controller and tests use:
  - one entry per shown hit;
  - visible only for shown hits;
  - `userData` holds identity, runId, key and rank.
- **Cost.** Few draw calls, few triangles, `depthWrite` off.
- **Materials.** Keep the robot's materials warm. Tune emissive intensity only, and only for the eyes and the tray glow if bloom needs it.

### 6. `readAnchors`

Write two points in world space, every frame, without allocating:
- the visor centre: the centre of the face/visor mesh, not the head pivot;
- the tray centre.

### 7. `advance(now)` and `settle()`

- `advance(now)` returns true while anything moves, and idle motion counts. The render lane renders continuously while it is true.
- Return false when settled, under reduced motion, or when disposed.
- `settle()` snaps to the current target with no residual motion. It is used for suspension and zero size.

### 8. Reduced motion

- No idle loop, beats, gaze or springs.
- Settled poses apply immediately (existing behaviour), and `advance()` returns false once they are applied.
- Live toggling works in both directions.

### 9. Tests

Add `robot/verify-motion.mjs`, covering:
- spring convergence, with no NaN;
- a deterministic blink schedule;
- beat selection from snapshots (phase, tray, result, pose);
- reduced-motion stillness;
- `settle()`;
- gaze clamping;
- `readAnchors` values;
- card and shard visibility semantics;
- disposal of geometries and materials.

Update existing robot assertions in `verify-controller.mjs` only where behaviour changed on purpose. For example, check exact pose rotations under reduced motion or after `settle()`.

### 10. Performance

- `advance()` takes at most 0.3 ms per frame on desktop.
- No per-frame allocations. Verify this by inspection and with a micro-benchmark, and note it in your README.

## Checks

All must pass in your worktree before you report done. A non-zero exit is a failure: fix it, or report it as a blocker with the output.

```sh
npm run typecheck
node --test components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/robot/verify-motion.mjs
npm run test:assistant && npm run eval:assistant
npm run lint
npm run build -- --no-lint
```

- Name any further test file in your report.
- Stop your dev server before building; only one process may write `.next`.
- Update tests for behaviour you change on purpose. Never delete or weaken a test just to get a green result.

## Browser verification

- **Run it.** Run the app on **port 4212** with `npx next dev -p 4212`. The Studio is at `/studio`.
- **What to judge.** On your branch, the controller still re-renders the whole room every frame while `advance()` returns true (the render lane replaces that in parallel), so expect a lower frame rate. Judge the quality of the motion, not performance.
- **What to record.** Record a frame sequence for each of: idle, summoned, thinking, presenting, no-match and goodbye. Use 6–10 screenshots over about 2 s per beat, or a WebM if you can. Also record a reduced-motion still.
- **Tools.** Use Orca's browser (see the `orca-cli` skill) or the chrome-devtools MCP.
- **Where it goes.** Save everything in `design/studio-refinement/build-v01/motion/`, with a `README.md` that says what you checked, how, and the results.

## Done when

- All checks pass.
- The robot visibly idles, reacts to every assistant state, and follows the pointer.
- Reduced motion is still.
- The evidence folder has the frame sequences and the README, including the micro-benchmark.

## Report

Finish with Orca's `worker_done`, including:
- what changed, by file;
- how it meets the goals;
- every check, with its exit code and pass counts;
- evidence paths;
- known gaps;
- requests for other lanes;
- your final commit SHA(s).
