# Lane spec: night (night-studio look on today's room)

## You are

One of four parallel Claude workers on Track 1 of the Studio refinement for Owen's portfolio site (Next.js 15 App Router, React 19, TypeScript, Three.js 0.187). The other lanes work at the same time on separate branches, and the coordinator merges them.

## Goal

Relight today's pilot room (`components/studio/scene/build-studio.ts`) to the night-studio mood of frames 02 and 07:
- darker and screen-lit;
- warm amber LED strips and wall lights;
- deep blue-black shadows;
- light haze.

Leave the renderer (render lane) and the GLB alone.

## Read first

1. `design/studio-refinement/plan-v01.md`. It sets the decisions, palette, architecture, contracts, lane ownership and budgets, and it is authoritative for this work.
2. The north-star frames in `design/studio-refinement/direction-v01/`:
   - `02-room-b-night-studio.jpg`: the room mood. This is your main target.
   - `07-north-star-night-cyan.jpg`: the room with holograms.
   - `00-current-preview.jpg`: today's room.

   The README there lists artefacts that are not targets. Later frames add a ceiling truss, a second light bar and a shelf plant; those are not proposals.
3. `design/studio-v2/scene-art-direction.md`: the room's framing and art intent.
4. `CONTRIBUTING.md`: checks and evidence norms.

## Workspace and Git rules

- **Branch.** You are in your own Orca child worktree, on your own branch, created from the coordinator's contract checkpoint on `feature/portfolio-assistant` (`git log -1` shows it).
  - Commit finished work on this branch in focused commits (`feat:`, `fix:`, `test:`, `docs:`).
  - Never push, merge, switch branches or touch other worktrees.
  - `C:\Users\Owenc\orca\Portfolio-assistant` belongs to the coordinator. `C:\Users\Owenc\orca\Portfolio` belongs to Owen's Studio v2 work.
- **Setup.** Orca runs `npm install` as the worktree's setup step, in parallel with you. Wait for it to finish before running checks.
  - If `package-lock.json` changes, restore it with `git checkout -- package-lock.json`.
  - Add no npm dependencies.
- **Ownership.** Edit only the files your lane owns. If you need a change in another lane's file, don't make it. Describe it in your report, or ask the coordinator with Orca's `ask` command if it blocks you.
- **Privacy.** Don't send screenshots or repository content to external services.

## Shared constraints

- Render on demand when nothing moves.
- Keep project selection readable and accessible.
- Budgets:
  - 200 draw calls or fewer;
  - 200,000 triangles or fewer;
  - exactly one shadow-casting light;
  - 2,500,000 encoded bytes or fewer of scene JS and assets.

## You own

- `components/studio/scene/build-studio.ts`: lights, materials, and new emissive and haze objects.
- `components/studio/scene/textures.ts`: procedural canvas textures, such as haze gradients and glows.
- A new `components/studio/scene/night/**`, if it helps.
- In `components/studio/scene/verify-pilot.mjs`, the assertions about lights or materials you change on purpose. Leave the GLB hash and pin checks untouched.
- The real-model paths in `verify-controller.mjs`, but only if your change breaks them mechanically. The render lane edits the renderer shim, so keep any edit minimal.
- `design/studio-refinement/build-v01/night/**`.

## Do not edit

- `controller.ts` and `render/**`. Exposure, tone mapping and bloom belong to the render lane.
- `load-pilot.ts` and its budgets.
- The pilot GLB and its profile.
- `build-full-studio.ts`. The full-kit room gets its baked night lighting later, in Studio v2 (Track 2).
- `robot/**`, `app/**`, `components/studio/assistant/**` and `lib/**`.

## Build

### 1. Light balance

- **Fill.** Lower the hemisphere and ambient fill to a cool, low level, so shadows go deep blue-black.
- **Shadow light.** Keep exactly one shadow-casting light; the controller asserts it. It may become the ceiling bar or stay the key light.
- **Practicals as the main sources.**
  - the ceiling bar: cool-neutral;
  - the triangular wall lights: warm amber;
  - the monitors' glow: cool light on the desk and keyboard;
  - the warm LED strips.
- **Cost of real lights.** Every real light adds shader cost to every lit material. Prefer emissive surfaces and additive gradient cards that read as light. Justify each real light you keep or add.

### 2. Emissive LED strips

- Thin warm-amber strips under the shelf and along the back edge of the desk (frame 02).
- Merge them into as few meshes as possible.
- Emissive intensity must exceed the bloom threshold, about 1.0 in linear space, so the render lane's bloom picks them up.
- They must also look right without bloom; your branch has none.

### 3. Haze

- 2–5 large additive planes with soft gradient textures, with `depthWrite` off.
- Place them in front of the wall lights and under the ceiling bar.
- Keep them very subtle and static. They belong to the cached room.

### 4. Screens

- The monitors read as the main cool light.
- Brighten their emissive appropriately, and keep their content readable.

### 5. Readability

The three project surfaces must stay clearly readable and discoverable in the darker room.

`controller.ts` `styleTargets()` sets three border colours:

| State | Colour |
|---|---|
| Selected | `#ffc779` |
| Hover | `#fff3d4` |
| Idle | `#6c5942` |

Check that they still read against the new materials. If the render lane should change them, say so in your report.

### 6. Budgets

- **Draw calls.** The full scene with the robot stays at or under 200 draw calls; today's peak is 125. Aim for 8 extra calls or fewer.
- **Triangles.** Keep added triangles negligible.
- **Network assets.** Add none. Generate textures procedurally. If a bitmap is essential, keep it at 60 KB encoded or less.

## Checks

All must pass in your worktree before you report done. A non-zero exit is a failure: fix it, or report it as a blocker with the output.

```sh
npm run typecheck
node --test components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs
npm run test:assistant && npm run eval:assistant
npm run lint
npm run build -- --no-lint
```

- If you add a test file, add it to the run and name it in your report.
- Stop your dev server before building. Only one process may write `.next`.
- Update tests for behaviour you change on purpose. Never delete or weaken a test just to get a green result.

## Browser verification

- **Run the app** on **port 4214** with `npx next dev -p 4214`. The Studio is at `/studio`.
- **Screenshots.** Take before-and-after screenshots at 1440 × 900 and 390 × 844, of the home view and of the view rotated right toward the robot. Show them beside frame 02.
- **Tools.** Use Orca's browser (see the `orca-cli` skill) or the chrome-devtools MCP.
- **Evidence folder.** Save everything in `design/studio-refinement/build-v01/night/` with a `README.md` covering:
  - what you checked, and how;
  - the results;
  - the renderer settings on your branch (ACES, exposure 1.2, no bloom);
  - recommended `LOOK` values for the coordinator's tuning pass: exposure, bloom threshold and strength, and vignette.

## Done when

- All checks pass.
- The room reads as the night studio of frame 02, with project surfaces still clear.
- The draw-call cost is reported.
- The evidence folder is complete.

## Report

Finish with Orca's `worker_done`, including:
- what changed, by file;
- how it meets the goals;
- every check, with its exit code and pass counts;
- evidence paths;
- known gaps;
- requests for other lanes;
- your final commit SHA(s).
