# Lane spec: ui (holographic assistant UI)

## You are

One of four parallel Claude workers on Track 1 of the Studio refinement for Owen's portfolio site (Next.js 15 App Router, React 19, TypeScript, Three.js 0.187). The other lanes work at the same time on separate branches. The coordinator merges them.

## Goal

Replace the opaque paper Ask dialog with cyan holographic glass windows that float beside the robot:
- a chat window;
- up to four source cards orbiting the robot, joined to its tray by light threads;
- the passage shown when a card is selected;
- a phone layout with a bottom glass sheet.

It stays fully accessible and works without the robot or WebGL. The Studio's project panel is not part of this change and must look unchanged.

## Read first

1. `design/studio-refinement/plan-v01.md`: decisions, palette, architecture, contracts, lane ownership and budgets. It is authoritative for this work.
2. The north-star frames in `design/studio-refinement/direction-v01/`:
   - `07-north-star-night-cyan.jpg`: desktop layout. Chat on the left, cards orbiting the robot, threads from the tray.
   - `08-north-star-phone-night-cyan.jpg`: phone layout. Cards fanned above, chat as a bottom sheet.
   - `03-assistant-searching-amber.jpg`: the searching beat. Build it in cyan.
   - `05-assistant-sources-cyan.jpg`: the hologram styling.

   The README in that folder lists artefacts that are not targets, such as garbled model text and placeholder passages. Use the site's real copy.
3. `CONTRIBUTING.md`, for checks and evidence norms.

## Workspace and Git rules

- **Branch.** You are in your own Orca child worktree, on your own branch, created from the coordinator's contract checkpoint on `feature/portfolio-assistant`. `git log -1` shows it.
  - Commit finished work on this branch in focused commits (`feat:`, `fix:`, `test:`, `docs:`).
  - Never push, merge, switch branches or touch other worktrees. `C:\Users\Owenc\orca\Portfolio-assistant` belongs to the coordinator, and `C:\Users\Owenc\orca\Portfolio` to Owen's Studio v2 work.
- **Setup.** Orca runs `npm install` as the worktree's setup step, in parallel with you. Wait for it to finish before running checks.
  - If `package-lock.json` changes, restore it with `git checkout -- package-lock.json`.
  - Add no npm dependencies. Fonts can come from `next/font/google` if needed, for example a mono for labels. Keep the transfer small.
- **Ownership.** Edit only the files your lane owns. If you need a change in another lane's file, don't make it. Describe it in your report, or ask the coordinator with Orca's `ask` command if it blocks you.
- **Contract.** Keep the contract signatures in `lib/studio-anchors.ts`, in `lib/studio-contract.ts` (`assistantAnchors`) and in `components/studio/scene/robot/types.ts`. Ask before changing them.
- **Privacy.** Don't send screenshots or repository content to external services.
- **Assistant backend.** Generation stays disabled. Don't change retrieval or backend code.

## Shared constraints

- Reduced motion means no continuous motion.
- Keep keyboard, focus and screen-reader behaviour.
- An overlay failure must never break the room.
- The HTML stays usable without WebGL.

## You own

- `components/studio/assistant/**`: `StudioAssistantPanel.tsx`, `AssistantEntry.tsx`, `assistant.module.css`, and the new `holo/**`.
- `components/studio/StudioExperience.tsx`: the anchor channel and the overlay wiring.
- `app/studio/StudioShell.tsx` and `app/studio/studio.module.css`, assistant-related parts only. The project panel must look unchanged.
- `app/studio/panel-navigation.ts` and `panel-scroll.ts`, only if needed.
- Tests:
  - `tests/assistant/studio-panel.test.cjs`;
  - `tests/assistant/studio-experience.test.cjs`;
  - new tests under `tests/assistant/`;
  - `tests/helpers/**`, if needed.
- `scripts/verify-studio-assistant-browser.mjs` and `scripts/verify-studio-assistant-lifecycle.mjs`.
- `design/studio-refinement/build-v01/ui/**`.

## Do not edit

- `components/studio/scene/**`.
- `lib/assistant/**`. Consume the run state as it is.
- `lib/studio-anchors.ts` and `lib/studio-contract.ts`. Ask if you need a change.
- `app/api/**` and `app/ask/**`.

## Inputs

- **Run state.** `PresentationSnapshot` from `useAssistantRun`, defined in `lib/assistant/run-state.ts`:
  - fields: `run.phase`, `question`, `hits` (rank, key, title, heading, text, href …), `selectedKey`, notices and failures, `count`, `tray`, `result`, `pose`;
  - actions: `submit`, `cancel`, `close`, `select`.
- **Anchors.** Create one channel in `StudioExperience` with `useState(() => createAnchorChannel())`, pass it to `<StudioScene assistantAnchors={channel}>`, and subscribe to it in the overlay.
  - Position windows imperatively, with refs and transforms in requestAnimationFrame. Never position them with React state per frame.
  - The scene already publishes anchors on this branch. The robot is still static here and the camera does not move yet; other lanes add those. Your layout must work from whatever anchors arrive, including a moving robot and a camera that eases toward it when the panel opens.

## Build

### 1. Overlay

- Keep a native `<dialog>` opened with `showModal()` for the assistant. That keeps the top layer, focus containment, Escape and the inert background.
- Make the dialog transparent and full-viewport, with a transparent or very light `::backdrop`. The scene dims itself.
- Only the glass windows take pointer events.
- Check how clicking outside the current panel behaves, and keep that behaviour.

### 2. Chat window

On desktop the chat window sits on the left (frame 07). On phones it is the bottom sheet (frame 08).

- **Glass.** Follow the plan palette:
  - backdrop blur and darkening;
  - a cyan hairline border;
  - an outer glow;
  - faint scanlines;
  - a top highlight;
  - a subtle chromatic shimmer on the border only, turned off under reduced motion.
- **Header.** A label in the "ASK · SOURCE SEARCH" style: mono, letter-spaced, using the panel's real copy.
- **Question.** The visitor's question, shown as a bubble.
- **Status line.**

  | State | Shows |
  |---|---|
  | Requesting or retrieving | "Searching…" with an indeterminate progress shimmer |
  | Results | "Found 4 matching sources" |
  | No match | The no-match message with the contact offer |
  | Error | The error, with retry |
  | Cancelled | The cancelled message |
- **Input.** An "Ask another question…" input with a submit button, and Cancel while a search runs.

Keep the existing behaviours and the texts the tests rely on, unless you update those tests deliberately.

### 3. Source cards (up to 4)

- **Content.** Glass cards with a large index numeral (01–04), the title, the heading and a 3–4 line excerpt.
- **Launch.** When hits arrive, cards launch from the tray anchor (scale 0.2, opacity 0) to their orbit slots, with a spring and a 90 ms stagger.
- **Slots.** Place slots around the robot, sized from `pxPerUnit` and the viewport, clear of the chat window and the viewport edges. On desktop they form an ellipse around the head and body (frame 07).
- **Float.** A gentle bob of about ±4 px and a slow drift.
- **Threads.** SVG paths from the tray anchor to each card's nearest edge:
  - a cyan core with a glow;
  - a flowing dash and a travelling light particle;
  - drawn on as the cards launch.
- **Selection.**
  - Selecting a card (click, Enter or Space) expands it to show the full passage, with an "Open source" link (`href`).
  - The other cards dim, and the card calls `actions.select`.
  - Escape or a back control collapses it.
- **Semantics.**
  - Cards are buttons in a list, named like "Source 1 of 4: <title>".
  - Selection is exposed with `aria-pressed` or `aria-expanded`.
  - The passage region is labelled.

### 4. Phone

This applies at 640 px wide or less, or with a coarse pointer.

- The chat is a bottom glass sheet: safe-area padding, a maximum height of about 55 vh, scrollable.
- The cards are smaller and fanned around the robot above the sheet.
- Selecting a card opens its passage in the sheet.
- There is no horizontal page scroll.
- The input stays visible when the software keyboard is open.

### 5. Fallback

Use a fixed layout when anchors are null or not visible: while the robot is loading or unavailable, without WebGL, or when the robot is off-screen.

- The chat sits right-centre on desktop, or in the bottom sheet on phones.
- The cards sit in a column or grid beside the chat.
- They are still glass, with no threads.
- Never wait on anchors before showing the UI.

### 6. Reduced motion

- No orbit, float, launch springs, shimmer or thread flow.
- Cards fade in.
- Threads are static.

### 7. Accessibility

- Focus the input when the assistant opens.
- On close, return focus to the Ask entry, or to whatever opened it.
- A live region announces status changes only.
- Text contrast is at least 4.5:1 over the darkest and brightest areas of the room. Use enough backdrop darkening to get there.
- Focus rings are visible and cyan.
- Touch targets are at least 44 × 44 px.
- Every card and link is reachable by keyboard. Test with the keyboard alone.

### 8. Tests

- Update `studio-panel.test.cjs` and `studio-experience.test.cjs` for the new structure.
- Put the layout maths in pure functions, for example `holo/layout.ts`: slots, collision avoidance and the fallback. Cover them with node tests.
- Keep `npm run test:assistant` green.
- Update the selectors and flows in the browser scripts, and run them if you can.

## Checks

All of these must pass in your worktree before you report done. A non-zero exit is a failure: fix it, or report it as a blocker with the output.

```sh
npm run typecheck
node --test components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs
npm run test:assistant && npm run eval:assistant
npm run lint
npm run build -- --no-lint
```

- If you add test files outside `tests/assistant/*.test.cjs`, name them in your report. Files matching that glob already run under `test:assistant`.
- Stop your dev server before building. Only one process may write `.next`.
- Update tests for behaviour you change on purpose. Never delete or weaken a test just to get a green result.

## Browser verification

- **Run the app** on **port 4213** with `npx next dev -p 4213`. The Studio is at `/studio`.
- **Capture tools.** Use Orca's browser (see the `orca-cli` skill) or the chrome-devtools MCP.
- **Screenshots.** Take each at 1440 × 900 and 390 × 844:
  - the entry, closed;
  - searching;
  - four sources;
  - a selected card with its passage;
  - no match;
  - an error;
  - reduced motion;
  - the fallback without the robot (for example, block the robot GLB request);
  - keyboard focus states.
- **Evidence.** Save it in `design/studio-refinement/build-v01/ui/`, with a `README.md`. The README compares the result with frames 07, 08 and 03: what matches and what deliberately differs.

## Done when

- All checks pass.
- The assistant opens into glass windows beside the robot, cards launch and orbit with threads, and selecting a card shows its passage.
- The phone layout and the fallback work.
- Keyboard and screen-reader semantics hold.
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
