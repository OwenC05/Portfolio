# Render lane: renderer, camera and loop (build v01)

Branch `OwenC05/sr-render` from checkpoint `2592d3a`. Final code commit: `274c7ec`.

Goal: get the Studio renderer ready for a robot that moves all the time, and for the hologram presentation. Quality should go up, and performance should not get worse.

Everything here was measured locally, using headless Chrome against `next start`. No screenshots or repository content went to an external service.

## What the renderer does now

| Area | Behaviour | Where |
| --- | --- | --- |
| Cached room | The room (layer 0) renders into a 4× MSAA half-float target that has a depth texture. It renders only when invalidated: on load, camera movement, resize, a shadow refresh or a selection style change. A copy pass resolves the colour and depth into a plain cache target. | `render/pipeline.ts` |
| Live layer | Every frame draws a clip-space composite first. It restores the cached colour and depth (`gl_FragDepth`), applies the room dim and draws the robot's contact shadow. The live layer (layer 1: the robot and its hologram pieces) then draws depth-tested against the restored room, in the same multisampled pass. | `render/pipeline.ts`, `controller.ts` |
| Partial updates | Between room renders, only the area where live content is, or was last frame, changes. The restore, the live pass, the multisample resolve and the bloom prefilter are scissored to that area: live bounding spheres and the contact shadow projected each frame, plus 4 px of padding. The frame is redrawn whole after a room render, a dim change, a resize, unbounded content (points, lines, sprites, content at the near plane) or an area over 60 % of the frame. | `render/pipeline.ts` |
| Shadows | Exactly one shadow-casting light. The controller throws if a built room has any other number. The robot never casts into the cached shadow map; its contact shadow is analytic and drawn in the composite. | `controller.ts` |
| Post | Dual-filter bloom (threshold 1.0 linear, soft knee, 5 mips), then a grade pass to the canvas. The grade applies vignette, ACES (three's own `tonemapping_fragment`), sRGB output (`colorspace_fragment`) and static grain. Every value comes from `LOOK`. | `render/look.ts`, `render/pipeline.ts` |
| Display-referred content | Opaque `toneMapped: false` meshes (the screens) get a proxy in the same pass that writes alpha 0. The grade keeps those pixels at `min(rgb, 1)` instead of putting them through the filmic curve. This matches the direct path, where three skips tone mapping for those materials. | `render/pipeline.ts` |
| Fallback | Direct rendering, with the dim applied through `toneMappingExposure`, if post can't run or fails. Reasons: `no-half-float`, `no-msaa`, `setup`, `shader`, `gl-error`, `copy`, `post`, `allocation`. A post-only failure redraws directly in the same frame, so the room is never blank. Picking always uses the real camera. | `render/pipeline.ts` |
| Canvas | Before the context exists, `probePostSupport` asks a throwaway WebGL2 context (released at once) the same questions as `unsupportedReason`. When post will run, the canvas is created without MSAA, because the grade is a single full-screen pass and canvas MSAA would only add a resolve. Otherwise the canvas keeps MSAA for the direct path. DPR is capped at 1.5. | `controller.ts`, `render/pipeline.ts` |
| Shader warm-up | After the first frame of the room, and again for each robot, the pipeline issues compiles for every material, for the target its scene passes draw into. It doesn't wait for them, so objects the camera reaches later don't compile mid-transition. | `controller.ts`, `render/pipeline.ts` |
| Loop | The loop runs continuously only while `robot.advance(now)` returns true or a camera or dim transition is running. Otherwise it renders on demand. It suspends when the page is hidden, the canvas is offscreen or zero-sized, and resumes afterwards. An optional idle throttle (`LOOK.loop.idleFps`) keeps transitions and 1.5 s "beats" at full rate; it is off, see below. Turning reduced motion off restarts the idle loop. | `controller.ts` |
| Assistant camera | Opening eases yaw, pitch, FOV and the room dim over 700 ms. Yaw and pitch are solved so the robot's visor lands at the preset screen position; the eye never translates. Reduced motion snaps. Look-drag and view commands stay disabled while the assistant is open. | `controller.ts`, `render/framing.ts`, `view-config.ts` |
| Anchors | `publishAnchors` runs after every rendered frame and publishes either the frame's camera projection or `null`. `pxPerUnit = hostHeight / (2 · depth · tan(fov / 2))`, the CSS pixels per world unit at the head's depth. `visible` means the head and tray are in front of the camera and inside the host. `trackPointer` and `pointerExit` are kept. | `controller.ts` |
| Instrumentation | Canvas `data-` hooks: `studioRenderPath`, `studioRenderFallback`, `studioLoopMode` (`continuous`, `idle-throttled`, `on-demand` or `suspended`), `studioCanvasMsaa` (new), `studioDrawCalls` and `studioTriangles` (totals for every pass of the frame, including composite and post), `studioRoomRenders`, `studioDim`, `studioAssistantView`, plus the existing render count and camera hooks. | `controller.ts` |

## Checks (final commit `274c7ec`, clean tree, robot unmodified)

| Check | Exit | Result |
| --- | --- | --- |
| `npm run typecheck` | 0 | clean |
| `node --test verify-controller.mjs verify-pilot.mjs verify-full-kit.mjs verify-render.mjs` | 0 | 187 / 187 (controller 84, pilot 20, full kit 72, render 11) |
| `npm run test:assistant` | 0 | 113 / 113 |
| `npm run eval:assistant` | 0 | retrieval fixtures 17 / 17; generation not run (disabled); semantic review not performed |
| `npm run lint` | 0 | no warnings or errors |
| `npm run build -- --no-lint` | 0 | built; `package-lock.json` unchanged |

## Performance

### Method

The method is the same as `design/assistant/robot/integration/final-browser-v01/performance.run.mjs`. The scripts are in `method/`.

- **Build.** Production build (`next build`, then `next start -p 4211`). Chrome 157, headless, with a fresh browser context per run (cold HTTP cache).
- **GPU.** Intel UHD Graphics through ANGLE on Direct3D 11. This is the only GPU measured.
- **Windows.** 1440×900 at device scale 2 (canvas 2160×1350 after the 1.5 DPR cap), and 390×844 at device scale 1.5 (canvas 585×1266).
- **Continuous robot.** For measurement only, `robot/presentation.ts` was patched locally so `advance()` always returns true, keeping the robot moving as the motion lane's robot will. The patch was never committed, and every check above ran without it.
- **rAF request delay.** A wrapper records when each `requestAnimationFrame` was requested and when its callback started. p95 is nearest-rank over frames that drew (at least one GL draw call), in windows of at least 10.5 s.
- **Cases.** Idle: the robot visible (the phone presses Look right until yaw is at least 16). Ask: open the panel, ask "What have you built with retrieval?", and wait for four sources inside the window.
- **Draw calls and triangles.** Counted from the raw `drawElements` and `drawArrays` entry points, per frame. Peak is over the whole page lifetime.
- **Transfer.** Resource Timing `encodedBodySize` on a cold load after Ask. JS counts all JS on the page, which is conservative.
- **Runs.** Two per window and case, run desktop then phone, twice.

### Results, every run (budget: rAF request-delay p95 ≤ 33 ms)

| Build | Run | Window | Idle p95 | Idle fps | Ask p95 | Ask fps | Ask max | Pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `946ad16` (before optimisation) | 1 | desktop | **33.9** | 34.4 | **34.1** | 33.4 | 141.8 | **fail** |
| | 1 | phone | 17.6 | 56.1 | 24.7 | 52.7 | 71.1 | pass |
| | 2 | desktop | **38.7** | 34.9 | **35.6** | 34.2 | 243.6 | **fail** |
| | 2 | phone | 17.8 | 56.5 | 17.7 | 55.3 | 62.4 | pass |
| scissored live pass, `autoClear` off (working tree before `4c88920`) | 1 | desktop | **37.9** | 33.6 | **36.2** | 35.6 | 83.0 | **fail** |
| | 1 | phone | 16.3 | 60.1 | 16.2 | 58.8 | 68.2 | pass |
| | 2 | desktop | **37.3** | 41.5 | **43.6** | 32.2 | 425.1 | **fail** |
| | 2 | phone | 15.8 | 60.1 | 15.9 | 58.0 | 124.9 | pass |
| `4c88920` (+ prefilter scissor, canvas without MSAA) | 1 | desktop | 16.2 | 57.3 | 19.1 | 51.1 | 239.7 | pass |
| | 1 | phone | 16.2 | 60.0 | 16.0 | 59.8 | 22.7 | pass |
| | 2 | desktop | 16.2 | 60.0 | 16.2 | 56.4 | 121.0 | pass |
| | 2 | phone | 16.3 | 60.0 | 16.0 | 59.8 | 53.1 | pass |
| **`274c7ec` (final, + shader warm-up)** | 1 | desktop | 16.1 | 59.9 | 17.2 | 54.5 | 172.2 | pass |
| | 1 | phone | 16.2 | 60.0 | 15.8 | 59.7 | 65.3 | pass |
| | 2 | desktop | 16.2 | 60.0 | 18.2 | 53.5 | 183.6 | pass |
| | 2 | phone | 16.2 | 60.0 | 15.9 | 60.0 | 22.8 | pass |

The earlier build in the brief failed one desktop run at 41.6 ms. I did not measure the unmodified checkpoint, which the brief made optional. All loop-mode samples in these windows were `continuous`, as expected with the patched robot.

Raw data: `perf/1-946ad16-initial.json`, `perf/2-scissored-live-pass.json`, `perf/3-4c88920-gpu-cuts.json`, `perf/4-274c7ec-final.json`.

### Budgets (final)

| Budget | Limit | Desktop | Phone |
| --- | --- | --- | --- |
| Peak draw calls | ≤ 200 | 144 | 125 |
| Peak triangles | ≤ 200,000 | 98,902 | 89,334 |
| Shadow-casting lights | exactly 1 | 1 (asserted at build) | 1 |
| Canvas DPR | ≤ 1.5 | 1.5 | 1.5 |
| Encoded scene JS and assets, cold load after Ask | ≤ 2,500,000 B | 1,198,866 B (JS 323,394, GLB 875,472) | same |

Steady idle frames draw 32 calls and 37,687 triangles: the composite, the robot, 9 bloom passes and the grade. A room render adds the room's 60 to 110 calls.

### Where the GPU time went (desktop idle, post path)

These come from the `EXT_disjoint_timer_query_webgl2` queries in `method/gputime.mjs`, segmented at each framebuffer bind, as the median over about 150 to 240 frames.

| Pass | `946ad16` | `274c7ec` |
| --- | --- | --- |
| Live pass (restore + robot, 4× MSAA) | 8.72 ms | 2.22 ms |
| Resolve segment | 3.61 ms | 4.44 ms |
| Bloom prefilter (half resolution) | 2.11 ms | 0.07 ms |
| Largest bloom upsample | 1.44 ms | 0.89 ms |
| Grade to canvas | 4.24 ms (MSAA canvas) | 3.07 ms (plain canvas) |
| **Total (median)** | **20.83 ms** | **11.49 ms** |

Two caveats: on ANGLE/D3D11, the timer queries can't see a full multisample resolve (`method/blitbench.mjs` measures it as 0 ms) or the canvas's own resolve at present time, so the split between resolve and present is approximate. The rAF delay figures above are the reliable measure. Most of the final gain came from dropping canvas MSAA, which the queries could not see at all.

### Idle throttle decision

The brief asked me to measure idle-only frame cost and throttle to 30 fps if that was worthwhile. After the optimisations, idle frames with the moving robot run at 60 fps on both windows (p95 16.1 to 16.3 ms, callback p95 1.1 to 3 ms). So the throttle is not worth it, and `LOOK.loop.idleFps` stays `0`.

The throttle is implemented and tested (R6). Setting it to 30 keeps camera and dim transitions, presentation beats and pointer beats at full rate for `LOOK.loop.beatHoldMs`.

### The assistant transition on desktop (known gap)

`method/diag-ask.mjs` times GL calls and frames during Ask. Measured on `274c7ec`:

- **Desktop:** the 700 ms ease gets 12 to 13 room re-renders, about 18 fps. Each frame takes 4 to 7 ms of main-thread time. The worst frame delay is about 160 ms, which includes the panel's first-frame work (132 ms of callback time) shared with phone.
- **Phone:** the same ease gets 36 to 41 room re-renders, about 50 fps.

Before the warm-up, desktop also stalled 87 to 205 ms in a shader status query, for a program first used during the ease. The warm-up removed that. The remaining cost is GPU: while the camera moves, every frame re-renders the whole room at 2160×1350 with 4× MSAA in half float.

p95 still passes, because the ease is short. A follow-up could render the room at a reduced scale while the camera moves: a viewport on the frame target, with the copy pass upscaling into the cache. The settled frame would be full resolution, as now. I did not build it in this round.

## LOOK (`render/look.ts`)

The values start from the night lane's suggested values (`601812d`). The coordinator does the final tuning.

| Key | Value | Notes |
| --- | --- | --- |
| `toneMapping` | `'aces'` | Chosen against frames 02 and 07 (see below) |
| `exposure` | 1.15 | Shared by both paths |
| `bloom.threshold` / `knee` | 1.0 / 0.35 | Linear HDR; only emissives above 1.0 glow |
| `bloom.strength` / `radius` / `levels` | 0.4 / 0.5 / 5 | |
| `vignette.strength` / `radius` / `softness` | 0.3 / 0.45 / 0.65 | Independent of aspect ratio |
| `grain` | 0.03 | Static, peak to peak in display space; also dithers dark gradients |
| `dim` | 0.55 | Brightness of the room while the assistant is open; the live layer stays at 1 |
| `transitions.assistantMs` | 700 | |
| `contactShadow` | strength 0.55, radius 0.2, growth 0.7, fadeHeight 0.9, band 0.05 | |
| `samples` | 4 | MSAA for the HDR targets; below 2 the post chain is not used |
| `loop.idleFps` / `beatHoldMs` | 0 / 1500 | |

**ACES or AgX.** Compare `captures/tonemap-aces-*.jpg` with `captures/tonemap-agx-*.jpg`. These are dev-server captures from before the screen fix, so the Next.js dev badge shows and the screens are still on the curve.

- ACES keeps the dark, warm, higher-contrast night-studio read of frames 02 and 07: deep walls, saturated wood and brass, and the triangle panels as the brightest practicals.
- AgX lifts and greys the walls, flattens the practicals and makes the room read as daytime.

## Display-referred screens

Before `946ad16`, the post path put the screens' `toneMapped: false` colours through ACES, which crushed the dark navy. With the alpha-0 proxies, the post and direct paths now give the same pixel. In a screen corner, both read (24, 34, 35).

Transparent `toneMapped: false` content, such as holograms, stays on the filmic curve on the post path; see gaps.

## Framing

| Size | Preset | Measured |
| --- | --- | --- |
| 1440×900 (frame 07) | head at 62 % across, 40 % down, FOV 40 | head about 62 % and 39 %; room dimmed to 0.55; `captures/post-desktop-ask-scene.jpg` |
| 390×844 (frame 08) | head at 50 %, 22 %, FOV 48 | the robot sits in the upper part, above the 55vh sheet; `captures/post-phone-ask-scene.jpg` |
| 1024×768 | desktop preset (the phone preset applies at width ≤ 640 or aspect < 0.9) | head at about x 635, y 307; robot spans about x 570 to 705, leaving about **319 px to its right**; `captures/framing-1024-*.jpg` |
| 1280×800 | desktop preset | head at about x 794; `captures/framing-1280-*.jpg` |

At 1024 px wide, the 62 % framing leaves room for a 280 px passage to the robot's right. To its left are about 570 px in total. A 280 px passage fits between the chat window and the robot only if the chat window ends by about x 290. This branch's current dialog runs from x 64 to 672 at 1024 (and 192 to 800 at 1280), so it overlaps the robot. The UI lane's narrower chat window is what will decide this.

## Captures (`captures/`, all from `274c7ec`, production build)

- `post-*`: the post path. `direct-*`: the direct fallback, forced by hiding the half-float colour-buffer extensions.
- `*-idle`, `*-ask` (panel open, four sources), `*-ask-scene` (the same frame with the dialog hidden for the capture, to show the dim and framing), and `*-robot-crop` (2× crops of the silhouette for halo and stair-step checks; both clean).
- `post-capture.json` and `direct-capture.json` hold each capture's canvas hooks: path, fallback reason, loop mode, draw calls, FOV, yaw, pitch, dim and view mix.
- The robot isn't on screen in the phone idle view at the default yaw; the captures don't press Look right.

## Known gaps

1. **Desktop transition smoothness** on integrated GPUs: about 18 fps during the 700 ms ease (see above).
2. **Direct fallback limits.** It has no contact shadow. The dim also darkens the robot, because exposure is global, and doesn't reach `toneMapped: false` screens. A shadow refresh includes the robot. Since `4c88920`, a runtime post failure (as opposed to a missing capability at startup) leaves the canvas without MSAA, because the canvas attributes are fixed at creation.
3. **Transparent display-referred content.** Transparent `toneMapped: false` materials, such as hologram cards, stay on the filmic curve on the post path but not on the direct path.
4. **Night lighting** is not on this branch, so the final look needs checking after integration with the night lane.
5. **Hardware coverage.** Measurements cover one GPU (Intel UHD through ANGLE/D3D11), in headless Chrome only.
6. **Lazy compiles.** On a second visit, one 58 ms status wait remained where ANGLE finished a compile lazily.

## Requests for other lanes

- **Motion (robot):**
  - Emissives need more than 1.0 linear to bloom.
  - The presenting projector at 2.0 compresses through ACES on both paths if its material is tone-mapped. If it is `toneMapped: false`, it clips on the direct path and, being transparent, is tone-mapped on the post path. Keep it tone-mapped.
  - The controller moves robot children to layer 1 automatically, including hologram pieces added later.
  - `setPointer` gets one frame, so `advance()` should return true while the gaze eases.
  - Return false from `advance()` when reduced motion is on, so the loop stops.
- **Night:** keep `instanceof THREE.Light && castShadow` (their line 119); it merges cleanly with the one-caster assertion.
- **UI:** see Framing for 1024. `visible` is true whenever both the head and the tray project inside the host.
