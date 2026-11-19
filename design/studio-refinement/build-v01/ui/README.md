# UI lane: hologram Ask overlay, build v01

Captured on 19 November 2026 from `next dev` on port 4213 (`/studio`), in headless Chrome with GPU rendering (ANGLE, Direct3D 11). Every question went to the real `/api/assistant` route; nothing was mocked except where noted. Generation stays disabled, so every result is source-only.

**What the captures cannot show yet.** The room is still the pre-night-lane room, and the camera is the pilot camera from before the render lane:

- **Desktop:** the robot sits small, near the right edge, rather than at about 62% across.
- **Phone:** the robot is out of shot, so the phone captures use the fixed layout (a 2 × 2 card fan above the sheet) instead of orbiting.

Both modes are covered by the layout tests. On a phone, orbit starts once the render lane frames the robot in the upper half of the screen.

## Captures

Each state was captured at 1440 × 900 (`desktop-*`) and at 390 × 844 (`phone-*`). The phone captures use mobile and touch emulation.

| # | State | How it was reached |
| --- | --- | --- |
| 01 | Entry, closed | Fresh load, scene ready |
| 02 | Keyboard focus on the Ask entry | Tab until the entry has focus, showing the cyan ring |
| 03 | Ask open, idle | Enter on the entry; focus goes to the question field |
| 04 | Searching | Question submitted while the request is held open: question bubble, "Searching…" with the shimmer bar, Cancel |
| 05 | Four sources | Real query: "What has Owen worked on at LexisNexis?" |
| 06 | Keyboard focus on a card | Tab from the field to source 01, showing the cyan ring |
| 07 | Selected card with its passage | Enter on the focused card: passage, Open source and Back; the other cards dim |
| 08 | No match | Real query: "Which submarines explored Neptune?" Shows the no-match message and the contact link |
| 09 | Error | `/api/assistant` blocked at the network layer. Shows the connection-failed alert and Try again; the status line stays empty |
| 10 | Reduced motion | `prefers-reduced-motion: reduce` emulated. `document.getAnimations()` is empty: no float, shimmer or flow |
| 11 | Fallback without the robot | `assistant-apprentice-v03.glb` blocked. Chat at right-centre, a card grid, no threads, still glass |

`states-desktop.json` and `states-phone.json` record, for every capture:

- the stage's layout mode (`orbit` or `fallback`);
- `compact`, `live` and `result`;
- the card count;
- the status and alert text;
- the focused control;
- the scene canvas data;
- whether the page scrolls horizontally (it never does).

## Against the direction frames

**Frame 07, the desktop north star.** The overlay matches the composition:

- the chat glass sits on the left, labelled "ASK · SOURCE SEARCH", with the question bubble, "Found 4 matching sources" and "Ask another question…";
- up to four numbered cards (01–04) orbit the robot, joined to its tray by cyan light threads, each with a glow core, flowing dash and travelling spark (`desktop-05`, `desktop-07`).

Departures from the frame, on purpose:

- **Cards are flat, not tilted.** They stay screen-aligned and readable, so full text and focus rings never shear.
- **Card faces show their real passage text** rather than a title-only face, because a 3–4 line excerpt is part of the spec.
- **The selected card opens in place** as a larger passage window beside the robot, not as a fifth panel.
- **Cards use a dense cyan tint instead of a backdrop blur.** A backdrop filter on moving layers over the WebGL canvas halved, or completely stalled, frames on this GPU. Only the stationary chat window blurs and darkens the room behind it.

Contrast measured against the brightest room pixels, a white highlight and an amber LED tone:

| Surface | Contrast |
| --- | --- |
| Chat | 4.87:1 for the dimmest text, in the worst case: a white backdrop (brightness 0.55) under the top highlight |
| Cards | 6.59:1 or better for the dimmest text |

**Frame 08, the phone north star.**

- The chat is a bottom sheet: at most 55% of the screen height, with safe-area padding, scrolling inside itself, and a Close button.
- The cards fan out above it.
- The open passage takes the sheet's place, with Open source and Back still within reach (`phone-07`).

The frame's robot-above-sheet orbit waits on the render lane's phone framing. Until then the fixed fan keeps every card on screen. At 320 px the cards narrow so that two columns still fit; the browser check covers this.

**Frame 03, searching.** The structure is the same: the question bubble, a single-line "Searching…" status with a progress beam, and the input below.

- The palette is cyan instead of amber, as chosen in frame 07.
- Cancel appears only while a search runs (`desktop-04`, `phone-04`).
- The robot's own "thinking" pose and the tray projector belong to the motion lane.
- Cards enter 180 ms after hits arrive, still 90 ms apart, so each one grows out of the motion lane's fading tray shard (`launchDelay` in `holo/layout.ts`).

## Browser checks

Both lane scripts were run end to end against this build:

| Script | Result | Output |
| --- | --- | --- |
| `scripts/verify-studio-assistant-browser.mjs` | 26 of 26 checks passed | `browser-smoke-checks.json` |
| `scripts/verify-studio-assistant-lifecycle.mjs` | 16 of 16 checks passed | `browser-lifecycle-checks.json` |

The browser script covers:

- the real query;
- card labels and full passages;
- Enter to expand, then Escape to collapse;
- the sheet and card fan at 390 and 320 px;
- a long draft;
- Escape to close;
- reopening.

The lifecycle script covers:

- a trusted click on the robot;
- arrow-key wrap;
- Enter to expand and Escape to collapse;
- Cancel restoring the question;
- a single error alert;
- real no-match;
- hash navigation;
- the project panel taking over;
- keyboard navigation to a source.

The Orca browser page is hidden while another worktree is in view, which stalls the scene, so the scripts ran through `capture/orca-daemon.mjs` and `capture/orca-shim.mjs`. These are a local headless-Chrome stand-in for the Orca browser commands the scripts call (`ORCA_BIN=node`, with the shim preloaded through `NODE_OPTIONS=--import`). The scripts themselves are unchanged for Orca.

## Frame timing

These figures come from headless Chrome on the same integrated GPU, so they are indicative rather than certified.

| State | fps | p50 frame | p95 frame |
| --- | --- | --- | --- |
| Ask closed | 57 | 17.7 ms | 18.5 ms |
| Four sources, settled (`capture/perf-iso.mjs`) | 56–60 | 17.8 ms | 18.7 ms |
| Four sources, first ~3 s after results arrive | 45.6 | 17.9 ms | 36 ms |
| Passage open | 56.6 | 17.7 ms | 18.4 ms |

The slower row is the transient while cards launch, threads draw on and the robot reacts. In the settled state, hiding any single layer (threads, glow, shimmer, the chat backdrop or shadows) changes the p95 by about 1 ms, so no one layer dominates.

## Reproducing

```
npx next dev -p 4213
SCRATCH=<temp dir> node design/studio-refinement/build-v01/ui/capture/evidence.mjs <out dir> desktop
SCRATCH=<temp dir> node design/studio-refinement/build-v01/ui/capture/evidence.mjs <out dir> phone
```

`capture/cdp.mjs` expects Chrome at its default Windows install path.
