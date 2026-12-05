# Inspect mode and the way into it

## What ships

After the opening pan, the bottom-bar hint gives way to **What’s on the screens?** and **Inspect the studio**. The button stays in place for **Leave inspect mode**, keeps keyboard focus, and announces each change through a polite status. Escape leaves the drawing. The invitation glows once per browser tab session. Reduced motion skips both the glow and the 350 ms fade.

The drawing samples the room’s existing colour and depth textures. The warm contours, dark wall lights and faint 24 CSS-pixel grid are kept in a render target. The live robot retains its colour, light and contact shadow. Mixing the two retained textures produces the fade. Opening inspect again at the same camera pose reuses the drawing until the room changes. The direct WebGL path builds a colour/depth target on demand when the usual floating-point post-processing targets are unavailable.

The four physical screen planes show their blueprint diagrams. Screen loops pause while the drawings are visible, then recover their original textures. The header and room controls step aside, and the way out stays above Ask on a phone. In portrait, the notes follow the two front-facing screens. At 710 CSS pixels high or less the Projects note and build table use native disclosures so the visitor can read either without losing the whole drawing. The desktop notes and tags remain in the accessibility tree in portrait. The SVG lines, rings and dots are decorative.

## Design review

The four production stills use reduced motion so the robot, camera and screen loops hold the same pose across each pair. Inspect generated its line drawing once in each viewport. The browser reported the post-processing path and retained focus on the pressed switch. The desktop still includes the live robot. At the phone’s resting view the robot is outside the frame.

| Viewport | Colour room and way in | Inspect drawing before annotations |
| --- | --- | --- |
| 1440 × 900 | [Colour](r3-inspect/gate/1440x900-colour.webp) | [Inspect](r3-inspect/gate/1440x900-inspect.webp) |
| 390 × 844 | [Colour](r3-inspect/gate/390x844-colour.webp) | [Inspect](r3-inspect/gate/390x844-inspect.webp) |

Inspect holds the layout’s resting camera while the visitor reads. Leaving restores the previous look direction. The switch uses the same bottom-bar grid cell in both views.

The coordinator approved the four paired stills before the notes or blueprint faces were built. In response to that review, the final drawing gives the wall lights dark interiors and excludes all four display faces from the edge pass. The four gate files were re-encoded as lossy WebP at quality 85 after the review.

## Placement and screenshots

The measurements are the shortest edge-to-edge distances in CSS pixels. The verifier reads the rendered HTML rectangles and independently projects the robot visor mesh vertices. For visible visors it takes the minimum across a 3.6-second sweep, which includes a complete 3.5-second motion beat. The dash in the visor column means the robot is outside the phone camera. All seven pairs are lossy WebP at quality 85 and use the stated CSS viewport dimensions.

| Viewport | Visible notes and tags | Between notes, px | To visor, px | To switch, px | Stills |
| --- | ---: | ---: | ---: | ---: | --- |
| 1440 × 900 | 8 | 9.50 | 27.26 | 153.78 | [Way in](r3-inspect/1440x900-way.webp) · [Inspect](r3-inspect/1440x900-inspect.webp) |
| 1280 × 720 | 8 | 9.50 | 65.42 | 118.62 | [Way in](r3-inspect/1280x720-way.webp) · [Inspect](r3-inspect/1280x720-inspect.webp) |
| 1024 × 768 | 8 | 8.61 | 18.40 | 27.98 | [Way in](r3-inspect/1024x768-way.webp) · [Inspect](r3-inspect/1024x768-inspect.webp) |
| 390 × 844 | 3 | 24.17 | — | 6.11 | [Way in](r3-inspect/390x844-way.webp) · [Inspect](r3-inspect/390x844-inspect.webp) |
| 360 × 800 | 3 | 5.95 | — | 6.11 | [Way in](r3-inspect/360x800-way.webp) · [Inspect](r3-inspect/360x800-inspect.webp) |
| 320 × 568 | 3 | 10.81 | — | 26.13 | [Way in](r3-inspect/320x568-way.webp) · [Inspect](r3-inspect/320x568-inspect.webp) |
| 844 × 390 | 8 | 4.63 | 26.69 | 5.00 | [Way in](r3-inspect/844x390-way.webp) · [Inspect](r3-inspect/844x390-inspect.webp) |
| 1920 × 1080 | 8 | 9.50 | 169.11 | 253.74 | — |
| 2560 × 1440 | 8 | 16.44 | 296.92 | 458.49 | — |
| 1366 × 768 | 8 | 9.50 | 71.68 | 96.97 | — |
| 414 × 896 | 3 | 45.69 | — | 6.11 | — |
| 430 × 932 | 3 | 60.58 | — | 6.11 | — |
| 320 × 844 | 3 | 4.52 | — | 5.92 | — |
| 375 × 667 | 3 | 15.75 | — | 83.19 | — |
| 667 × 375 | 8 | 4.91 | 11.52 | 5.00 | — |

The narrowest measured gap between notes was 4.52 px at 320 × 844. The closest note-to-visor gap was 11.52 px at 667 × 375, and the smallest note-to-switch gap was 5.00 px in short landscape.

The browser also opened each short-phone disclosure at 320 × 568, checked the separate direct-rendering path at 1024 × 768, and exercised reduced motion at 390 × 844. It verified focus, polite announcements, Escape, the once-per-visit glow, the camera’s return to the prior heading, both front-facing blueprints on phones, and all original texture identities on exit. [Full browser measurements](r3-inspect/verification.json)

## Sources for the notes and screens

| Figure or statement | Where the displayed value comes from |
| --- | --- |
| BUILD | `next.config.mjs` reads the Vercel commit or the checkout’s Git revision, and stamps the UTC build date. With neither revision it displays **LOCAL BUILD**. Only the public revision and build date enter the Next environment map. |
| SCRIPT | The all-route budget sums the Brotli sizes of individual static JavaScript files. The note rounds decimal kilobytes. Its own source line gives the tested revision and date. |
| PASSING | The same committed record holds the counts from the CI studio command, assistant suite and offline retrieval fixtures. PASSING has its own date and revision label. The refresh script builds and measures the clean checkout, then writes the record only after every command succeeds. |
| Ask’s sources | The note counts records with `publication === 'published'` in `publishedKnowledge`. This build has seven. Ask writes from the passages its search retrieves and checks each quoted passage against its source. |
| Ask’s last test | `lib/assistant/ask-record.ts` contains the recorded 1 December live run. The note reads 25 questions, 20 answered, five declined and none failed the checks. The underlying record also holds 36 exact quotes out of 36. This lane used the offline runner. |
| One beat | `SYNC.beat` in the robot motion rig supplies 3.5 seconds. Head, body, hands and ribbon use this shared clock. |
| Four live faces | The studio model supplies the four monitor targets. Their existing 768 × 432 landscape and 400 × 640 portrait textures set the drawing sizes. The edge pass uses the separate room layer. |
| Raised research screen | The dissertation catalog record supplies **Research in progress**. SOURCE uses the newest owner log date, falling back to the published catalog date of 15 November 2026 while the log is empty. The two rows sit together in the blueprint data table. |
| Centre dissertation screen | The catalog’s preparatory benchmark used plain Qwen and paragraph-level TF-IDF retrieval, 20 questions, 40 primary outputs and a university GPU. It documents the four scoring checks and the publication boundary. |
| Application Copilot and TypeForge | The catalog gives each project’s status, workflow or model stages, public repository, evidence and open evaluation question. The diagrams reproduce those rows on the two side displays. |
| Room tags | The public `about-owen-interests` passage supports specialty coffee, custom mechanical keyboards and listening to and making music. Each pin projects the corresponding scene object. |

[Published catalog](../../../lib/knowledge/catalog.ts) · [Owner research log](../../../lib/knowledge/research-log.ts) · [Blueprint rows](../../../components/studio/scene/screens/blueprint-data.ts) · [Motion rig](../../../components/studio/scene/robot/motion/rig.ts) · [Ask record](../../../lib/assistant/ask-record.ts) · [Dated figures](../../../components/studio/inspect/verified-record.ts) · [Record refresh](../../../scripts/refresh-studio-inspect-record.mjs)

The captured BUILD row names `a6f478c` on 5 December 2026. SCRIPT and PASSING name `6b4dabd` on the same date. That clean checkout measured 458,734 Brotli bytes and 282 scene, 304 assistant and 17 retrieval checks. The final build after the record update measured 458,733 Brotli bytes. Both values round to the displayed 459 KB.

## Frame cost

The baseline uses commit `5a507b7` and production build `vaSjPJg-lerAtz-zDxd2_`. The final samples use build `lugpBq3b6Q3VxwsBxFXUD` from `a6f478c`. Private Windows Chrome reported ANGLE (Intel, Intel(R) UHD Graphics (0x00009A60) Direct3D11 vs_5_0 ps_5_0, D3D11). The phone is emulated at DPR 2 with the renderer capped at 1.5. CPU times cover animation callbacks that submitted a scene frame. GPU times use WebGL elapsed-time queries. The before and after captures came from separate runs on the same host.

| Same colour-room verifier | Submitted frames | CPU mean / p95, ms | GPU mean / p95, ms | Room redraws | Compositor drops |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before · desktop home, 1440 × 900 | 361 | 3.51 / 9.70 | 6.56 / 7.94 | 0 | 0 |
| Before · phone home, 390 × 844 | 100 | 5.04 / 8.10 | 5.31 / 6.73 | 0 | 0 |
| Before · phone after two turns right | 361 | 2.63 / 7.90 | 4.20 / 5.57 | 0 | 0 |
| After · desktop home, 1440 × 900 | 361 | 3.19 / 9.30 | 5.66 / 7.04 | 0 | 1 |
| After · phone home, 390 × 844 | 94 | 6.58 / 11.10 | 3.89 / 4.49 | 0 | 0 |
| After · phone after two turns right | 360 | 3.19 / 8.40 | 3.36 / 4.20 | 0 | 0 |

In the repeated colour-room test, the desktop compositor dropped one of 362 begun frames. The home phone recorded ten missed 60 Hz intervals out of 349 in the animation observer and zero compositor drops in its separate trace. The original colour runs recorded neither. [Original colour samples](r3-inspect/baseline-frames.json) · [Final colour samples](r3-inspect/final-colour-frames.json)

| Final viewport | Sample | Frames | CPU mean / p95, ms | GPU mean / p95, ms | Room redraws | Line draws |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1440 × 900 | Colour, six seconds | 360 | 3.66 / 9.30 | 6.18 / 7.30 | 0 | 0 |
| 1440 × 900 | First entry | 26 | 3.55 / 10.00 | 7.63 / 10.34 | 0 | 1 |
| 1440 × 900 | Inspect at rest, six seconds | 361 | 1.82 / 3.70 | 6.04 / 7.04 | 0 | 0 |
| 1440 × 900 | Leave | 27 | 4.51 / 12.00 | 6.73 / 7.57 | 0 | 0 |
| 1440 × 900 | Repeat entry | 27 | 2.15 / 3.80 | 6.48 / 7.71 | 0 | 0 |
| 390 × 844 | Colour, six seconds | 104 | 5.44 / 8.70 | 4.34 / 5.56 | 0 | 0 |
| 390 × 844 | First entry | 23 | 2.22 / 11.20 | 3.87 / 5.49 | 0 | 1 |
| 390 × 844 | Inspect at rest, six seconds | 0 | — / — | — / — | 0 | 0 |
| 390 × 844 | Leave | 21 | 2.60 / 5.60 | 3.24 / 3.65 | 0 | 0 |
| 390 × 844 | Repeat entry | 23 | 1.11 / 1.50 | 3.24 / 3.99 | 0 | 0 |

With the robot visible, the six-second desktop inspect sample averaged **1.82 ms CPU and 6.04 ms GPU** per submitted frame, compared with 3.51 and 6.56 ms before the change. With the robot outside the phone’s resting camera, inspect submitted **zero frames in six seconds**. The renderer drew the line texture once on first entry and reused it on exit and re-entry. Neither steady inspect sample redrew the physical room.

The transition rows include the submitted endpoint frames around each switch. Considering only frames with a mix strictly between zero and one, mean CPU / GPU time was **3.49 / 7.98 ms** on first desktop entry and **4.17 / 6.73 ms** on exit. On the phone those figures were **1.81 / 3.82 ms** and **2.32 / 3.24 ms**. Endpoint-to-endpoint transitions measured 349–350 ms across both devices. The reduced-motion run submitted only the endpoints.

The raw samples include CPU time, GPU time, draw calls and the fade amount for every submitted frame. [Inspect frames and transitions](r3-inspect/verification.json)

## Checks before and after

Each cell starts with the process exit code. Script sizes are raw, gzip and Brotli respectively. Both production builds used the normal Next font loader on Node 24.21.0. The retrieval check ran offline. Generation was disabled throughout the measurements. No model calls or keys were used.

| Command | Before · 5a507b7 | After · a6f478c |
| --- | --- | --- |
| CI studio command below | 0 · 282 passed, 0 failed | 0 · 282 passed, 0 failed |
| `npm run test:assistant` | 0 · 300 passed, 0 failed | 0 · 304 passed, 0 failed |
| `npm run eval:assistant` | 0 · 17/17, recall@4 1 | 0 · 17/17, recall@4 1 |
| `npm run typecheck` | 0 · no TypeScript errors | 0 · no TypeScript errors |
| `npm run lint` | 0 · no warnings or errors | 0 · no warnings or errors |
| `npm run build -- --no-lint` | 0 · 15/15 static pages | 0 · 15/15 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 · 30 files · 1,777,053 / 525,539 / 445,917 bytes | 0 · 32 files · 1,814,274 / 540,502 / 458,733 bytes |
| `node components/studio/scene/verify-controller.mjs` | 0 · 112 passed, 0 failed | 0 · 112 passed, 0 failed |
| `node scripts/verify-studio-read.mjs private <directory>` | 0 · 64 passed, 0 failed | 0 · 64 passed, 0 failed |
| `node scripts/verify-studio-screens.mjs <directory> --baseline` | 0 · three frame checks passed | 0 · three frame checks passed |
| `node scripts/verify-studio-inspect.mjs <directory>` | Added in this lane | 0 · 129 passed, 0 failed |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The static JavaScript total grew by 12,816 Brotli bytes across all routes. The line drawing and notes are loaded on entry. The existing budget and assertions are intact. A development run caught a missing default in the standalone shell and a rearranged camera condition that broke an existing mutation test. The shared shell still renders its original hint for callers without a switch, and the original arrival condition remains directly covered.

## Local commits and handoff

The implementation and evidence are on `OwenC05/r3-inspect`. The final report and screenshot commit follows the measured production revision.

| Commit | Change |
| --- | --- |
| `27718db` | Settled bottom-bar switch and inspect state |
| `fe134da` | Cached line drawing, live robot and fade |
| `fe26e34` | Byte-identical shared Ask record |
| `7db315b` | Baseline and review stills |
| `c63071d` | Dark emitter interiors and exclusion of screen ink |
| `95887e8` | Four sourced blueprints and scene-relative pins |
| `021e66f` | Accessible notes, responsive placement and figure sources |
| `caa20af` | Production Chrome and unit checks |
| `33d6685` | Review stills in the requested WebP format |
| `6b4dabd` | Preserved arrival mutation check and clearer refresh diagnostics |
| `dfaa750` | Refreshed, dated verification record |
| `a6f478c` | Robot-beat clearance measurement |

The coordinator approved the two public build fields in `next.config.mjs`, the only existing file touched outside the assigned ownership, and requested the new record-refresh script. The initial and final servers used ports 4362 and 4363 respectively, with private Chrome on port 9372. All three ports were released after verification. Verification used keyboard input and touch emulation on Windows. Physical-phone performance and a screen-reader listening session remain unmeasured. The coordinator will settle the raised screen’s final rows when Owen chooses his research lines.
