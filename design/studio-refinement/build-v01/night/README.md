# Night lane: evidence, build v01

19 November 2026. Branch `OwenC05/sr-night`, from contract checkpoint `2592d3a`. Commits on the branch: `8c25ac2` (relight) and `44359f7` (balance and tests).

This lane relights today's pilot room as the night studio of [frame 02](../../direction-v01/02-room-b-night-studio.jpg): a cool, low fill; deep blue-black shadows; and a hot cool-neutral ceiling bar. The light comes from the room's own fixtures:
- warm triangular wall lights;
- amber LED lines;
- slate-blue screens that act as the main cool light;
- faint additive haze.

The renderer and the GLBs are unchanged. Visual judgement here is the author's own; independent review is still pending, as `CONTRIBUTING.md` requires.

![Before, after and frame 02](compare-before-after-frame02.jpg)

[`compare-before-after-frame02.jpg`](compare-before-after-frame02.jpg) sets out each capture as before | after | north-star frame. The rows are desktop home, desktop rotated right toward the robot, and the four phone captures beside frame 02.

## What changed, by file

### `components/studio/scene/build-studio.ts`
- **Lights:** the new rig. See [Light rig](#light-rig).
- **Materials:**
  - darker, cooler wall, ceiling, rug and fabric;
  - hotter wall-light triangles;
  - two new unlit HDR emitters (`ceiling bar`, `led strip`);
  - the night window.
- **Objects:** two LED lines, plus seven additive light cards in three materials.
- **Screens:** monitors use the `night` screen tone.

### `components/studio/scene/textures.ts`
New procedural canvas textures, with no network assets:
- `nightWindowTexture`: a navy sky with a sparse lit skyline;
- `glowTexture`: a radial mask;
- `washTexture`: a top-lit wash mask.

The masks are white-on-black in `NoColorSpace`. `screenTexture` gains an optional `'night'` tone: a slate-blue panel and cool overlay. Its default path draws exactly as before, so `build-full-studio.ts` and `bind-full-kit.ts` are unaffected.

### `components/studio/scene/verify-pilot.mjs`
New test, "night rig: the ceiling bar is the one shadow light, practicals clear bloom and light cards stay static, additive and batched". It builds the real pilot room and asserts:
- exactly one shadow caster, which is the ceiling-bar SpotLight, with its target in the scene;
- five direct lights or fewer;
- one cool, low hemisphere fill with a near-black ground;
- LED, bar and triangle linear luminance above 1.0;
- LED lines batched into one instanced draw;
- each light card additive, transparent, without depth writes, masked in linear space and subtle;
- no light card casts or receives shadows or acts as an occluder.

The GLB hash and pin checks are untouched.

### `components/studio/scene/verify-controller.mjs`
One line (119), in a real-model path. The harness found the shadow light with `instanceof THREE.DirectionalLight`; it now uses `instanceof THREE.Light && castShadow`. The original CRLF/LF bytes are preserved, so the diff is one line.

## Light rig

| | Before (`2592d3a`) | After |
|---|---|---|
| Fill | Hemisphere `#dcdad0` / `#3a352d`, 1.15 | Hemisphere `#8a9bbb` / `#0b0f16`, 1.1: cool sky, near-black ground |
| Shadow caster | DirectionalLight key `#ffd9a8`, 2.6 | **SpotLight at the ceiling bar** `#e9eef7`, 12, angle 0.95, penumbra 0.75, decay 2, 2048² map, near 0.5 and far 8 |
| Ceiling bar | Point `#ffd2a0`, 12 | Replaced by the spot; the bar mesh is an unlit HDR emitter |
| Screen glow | (none) | Point `#9fc2e8`, 3, at (−0.3, 2.55, 0.55), range 4: cool light on the keyboard, the desk front and the robot's face |
| Wall triangles | Point `#ffb15c`, 8 | Point `#ffa94d`, 5, at (0.6, 3.85, −1.3), range 4.5: warm wall pool and the robot's rim |
| Floor lamp | Point `#ffdeb2`, 9 | Point `#ffcf96`, 5.5 |
| Window | Point `#9db4cc`, 4 | Point `#7f98c0`, 2.2: faint moonlit counterpoint |
| Door fill (pilot only) | Point `#ffdeb2`, 3 | Removed |
| **Direct lights** | **6** | **5** |

Every real light costs shader work on every lit material. Each one kept lights something a card can't:
- the spot shapes the desk pool and casts the one shadow;
- the screen glow fills the keyboard and the robot's face;
- the triangle light warms the wall and rims the robot;
- the lamp and window give the right-hand side its depth.

## Emitters and light cards

| Item | Material | Draws | Notes |
|---|---|---|---|
| LED lines: under the shelf and along the back edge of the desk | `led strip`, MeshBasic `#ffb25e` × 3.2 | 1 (2 instances) | Linear luminance 1.73, so bloom will pick it up; reads as a hot line without bloom |
| Ceiling bar | `ceiling bar`, MeshBasic `#eef3ff` × 3 | existing | Luminance 2.68 |
| Wall triangles | `glow`, emissive `#ffb25e` × 2.4 | existing | Emissive luminance 1.29 |
| LED spill: on the left wall, the back wall and the desk top | `warm wash`, additive `#ffb25e` × 0.16 | 1 (3 cards) | Wash mask, bright at the strip edge |
| Wall-light pool: on the wall and in front of the triangles | `warm glow`, additive `#ffa652` × 0.14 | 1 (2 cards) | Radial mask; haze in front of the wall lights |
| Haze under the bar, and its scallop on the back wall | `ceiling haze`, additive `#c9d8f0` × 0.1 | 1 (2 cards) | Wash mask |
| Night window | `night window`, MeshBasic, `toneMapped: false` | existing | Replaces the dusk texture |

The cards are static and use `depthWrite: false`. They cast and receive no shadows and are not occluders, so picking and the S-T3 surface test are unaffected. Because everything is static, the whole night look belongs in the render lane's cached room.

## How I checked

- **Browser:**
  - chrome-devtools MCP, in an isolated browser context against `npx next dev -p 4214`, at `/studio`;
  - device pixel ratio 1;
  - desktop at 1440 × 900, not mobile;
  - phone at 390 × 844, mobile with touch.
- **Views:** reached with the on-screen Look buttons:

  | Device | Home | Rotated right |
  |---|---|---|
  | Desktop | yaw −4 | yaw 16, two presses |
  | Phone | yaw −13 | yaw 7 |

  Extra desktop views: the right limit (yaw 58) and the left side (yaw −38).
- **Before captures:** the same server running `2592d3a`'s `build-studio.ts` and `textures.ts`. I checked those two files out temporarily, measured, and restored them from `HEAD`. The tree is clean.
- **Draw calls and triangles:**
  - An init script wraps the WebGL draw calls and counts them per animation frame. The peak is the first frame, which includes the shadow-map pass.
  - Steady counts come from the controller's canvas dataset (`studioDrawCalls`, `studioTriangles`).
- **Readability of project surfaces:**
  - Idle: visible in every capture.
  - Hover: a real DevTools hover over the canvas, because synthetic PointerEvents did not trigger hover.
  - Selected: chosen through the project-list link, which opens the dialog with the screen's border visible behind it.
- **Render on demand:** `studioRenderCount` and the draw-frame counter over 3 s idle.
- **Transfer:**
  - The lane's code, at `2592d3a` and `HEAD`, transpiled with TypeScript and minified with Next's bundled terser, then compressed with gzip and brotli.
  - The production chunk holding the room, measured after `npm run build`.

Screenshots and repository content stayed on this machine.

## Results

### Draw calls and triangles

| View | Before | After |
|---|---|---|
| Desktop peak (first frame, with shadow pass) | 125 | **120** |
| Desktop home, steady | 94 | 98 |
| Desktop rotated right (yaw 16) | 99 | 103 |
| Desktop right limit (yaw 58) | — | 94 |
| Desktop left (yaw −38) | — | 68 |
| Phone peak | 106 | **101** |
| Phone home | 54 | 58 |
| Phone rotated right (yaw 7) | 77 | 81 |
| Triangles, desktop home | 94,512 | 94,550 |
| Triangles, phone home / right | 41,300 / 85,552 | 41,338 / 85,590 |

Steady frames cost **+4 draws**: the LED lines and three card materials. That is within the target of +8 or fewer. The peak falls by 5, because the spot's frustum covers fewer shadow casters than the old directional light's box. Triangles rise by 38, against a 200,000 budget.

### Other measurements

- **Shadow casters:** exactly one, asserted both by the controller and by the new test.
- **Render on demand:** idle for 3 s gave 0 new renders and 0 new frames at 390 × 844. The console showed no errors or warnings.
- **Textures:** 12 → 14, from two 128² masks (about 128 KB of GPU memory). No network requests were added.
- **Transfer:**
  - The lane adds 2,580 B minified, 688 B gzip or 603 B brotli.
  - The production room chunk `703.*.js` is 54,146 B raw, 20,206 B gzip and 17,789 B brotli.
  - The 2,500,000 B cap is untouched in practice.
- **Readability:** all three border states read clearly against the darker room. No change is requested.

  | State | Colour | How it reads | Evidence |
  |---|---|---|---|
  | Selected | `#ffc779` | Bright amber frame | `after/desktop-1440x900-selected-copilot-behind-dialog.jpg` |
  | Hover | `#fff3d4` | Cream frame on the central screen | `after/desktop-1440x900-hover-dissertation.jpg` |
  | Idle | `#6c5942` | Tan frame around each slate screen | `after/desktop-1440x900-home.jpg` |

- **Mood against frame 02** (self-assessed):
  - **Matches:**
    - blue-black walls and ceiling;
    - the cool white bar and its desk pool;
    - hot triangles with a warm wall pool;
    - amber LED lines under the shelf and along the desk;
    - slate-blue screens as the main cool light;
    - a cool keyboard, and a warm-rimmed, front-lit robot.
  - **Missing:** frame 02's soft bloom halos and the visible haze cone under the bar. Both come from post-processing, so I left them to the render lane rather than faking them with brighter cards.

### Checks

| Check | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | Clean |
| `node --test …verify-controller.mjs …verify-pilot.mjs …verify-full-kit.mjs` | 0 | 165 / 165 pass, including the new night-rig test |
| `npm run test:assistant` | 0 | 113 / 113 pass |
| `npm run eval:assistant` | 0 | 17 / 17 fixture checks. Generation is not run, by design (the runner is offline) |
| `npm run lint` | 0 | No ESLint warnings or errors |
| `npm run build -- --no-lint` | 0 | Compiled. `/studio` is 12.4 kB, with 122 kB first-load JS |

`package-lock.json` is unchanged.

## Renderer settings on this branch

These are set by `controller.ts`, which this lane does not own:
- ACES Filmic tone mapping, with exposure **1.2**;
- sRGB output;
- PCF shadows, with `autoUpdate` false;
- **no bloom, vignette or grain**;
- device pixel ratio 1.5 or less.

Every capture above uses these settings.

## Recommended `LOOK` values

These are starting points for the coordinator's pass against frames 02 and 07.

| Setting | Value | Why |
|---|---|---|
| Exposure | **1.15** (range 1.1–1.2) | Bloom adds energy around the triangles and bar. A touch less exposure keeps the walls blue-black, not grey |
| Bloom threshold | **1.0** linear HDR, before tone mapping | Catches the bar (2.68), LED lines (1.73) and triangles (1.29). Leaves out the screens, the cards and the lit walls |
| Bloom strength | **0.4** (range 0.3–0.5) | Soft halos like frame 02. Above 0.5 the LED lines smear into the desk |
| Bloom radius | **0.5** | A wide, soft spread around the triangles and bar |
| Vignette | darkness **0.3**, offset **1.0** (three's `VignetteShader`) | Pulls the corners toward `#0b0f16` without darkening the panels and controls in the corners |
| Grain | static, about 0.03 | Optional. It breaks up banding in the dark gradients of the haze cards |

If bloom makes the triangle wall pool too strong, lower the `warm glow` card from 0.14 to about 0.1 in `build-studio.ts`. That is a night-lane value; ask me or change it at merge.

## Known gaps

- **No bloom on this branch.** The triangles, bar and LED lines read as hot flat shapes; their halos arrive with the render lane.
- **Haze is static.** It is a faint card, not a volumetric cone, so it is subtler than frame 02's beam. Strengthen it only once bloom is in.
- **Screens are LDR.** They use `toneMapped: false` MeshBasic. If the composer's `OutputPass` tone-maps the whole frame, the screens will get ACES and may shift slightly darker or less saturated. Compare them with the composer on and off.
- **Phone input.** On the phone I checked readability visually; I did not exercise touch selection.
- **Scheduling.** The p95 gate for desktop scheduling is not measured here. It belongs to the robot loop and the render lane.

## Requests for other lanes

- **render**
  - The shadow caster is now a **SpotLight**, not a DirectionalLight. Anything that assumes an orthographic shadow camera or a DirectionalLight must handle it. The controller's single-caster assertion already does.
  - If the live robot renders on its own layer or pass, enable that layer on the SpotLight and the four point lights. The robot's front light (screen glow) and warm rim (triangles) come from them.
  - Merge note: in `verify-controller.mjs` I changed only line 119. Keep `instanceof THREE.Light && castShadow` when you edit the renderer shim.
  - Use the `LOOK` values above.
- **ui**
  - The brightest parts of the room are the triangles, the ceiling bar and the LED lines. Holo glass placed over them needs its backdrop darkening to hold 4.5:1 for text.
- **Borders:** no change needed.

## Files

- `compare-before-after-frame02.jpg`: the comparison sheet.
- `before/`: captures of commit `2592d3a`:
  - `desktop-1440x900-home.jpg`
  - `desktop-1440x900-right.jpg`
  - `phone-390x844-home.jpg`
  - `phone-390x844-right.jpg`
- `after/`: the same four views, plus:
  - `desktop-1440x900-right-limit.jpg`
  - `desktop-1440x900-left.jpg`
  - `desktop-1440x900-hover-dissertation.jpg`
  - `desktop-1440x900-selected-copilot-behind-dialog.jpg`

The captures are JPEG at quality 88 and the sheet at 86: about 2.0 MB in total.
