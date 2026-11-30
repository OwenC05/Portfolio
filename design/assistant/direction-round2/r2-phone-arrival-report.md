# The robot on arrival

30 November 2026. The `r2-phone-arrival` worktree started at `8bab24c`. Measurements use the local production build on port 4335, with the page at `/studio`.

## What runs before the room appears

The controller requests the optional robot runtime alongside the room pilot. When the GLB is decoded and validated, the controller owns the asset until it can attach it to the room. It submits the room’s material programs together before the first draw. The post-processing path submits the robot subtree against the actual scene lights and HDR render target. The direct-render fallback warms the combined scene. The first robot draw runs at the opening camera pose with the canvas transparent. The next animation frame establishes the clock origin.

The room allows **800 ms** from completion of its own cold frame. An asset ready at the deadline qualifies even if the next animation callback runs later. With no asset at the deadline the plain arrival begins. A late download can finish in the background. Its decoder waits for settlement, and a decoded asset that missed the deadline stays detached until settlement. Removal, unmount and failure release outstanding work. A failed GLB leaves the room and project picking available.

On a phone the controller projects the real head through the resting phone lens. If the head would lie outside the frame, the first picture uses yaw 17°, pitch −8° and the phone FOV. The room fades for 900 credited ms, then the scene signals the page once to enable the tag. The heading holds through 1,400 ms. A cubic ease-in-out turns 30° over the next 1,800 ms. The existing screen anchors move the tag and hand the invitation to the phone dock when the robot leaves the frame. The desktop keeps its 12° cubic ease-out over 1,400 ms, with the tag released at settlement.

The page recovery limit is **6,500 ms**. At 15 fps, 64 intervals earning 50 ms take about 4,267 wall-clock ms. The clock-start frame, an 800 ms wait and frame alignment bring a healthy phone visit to about 5.2 s after room readiness. The margin allows normal scheduling variation. Trusted input, a view command, a panel opening, reduced motion and suspension retain the existing interruption behaviour.

## What the two timing trials found

In the first implementation the head was drawn before the fade, but the desktop still paused after settlement. Two recordings found 159.3 and 151.1 ms intervals. The scene callbacks at those gaps took 1.9 ms and no instrumented WebGL call exceeded 4 ms. A Chrome GPU trace placed 103 ms in Skia’s raster flush when the tag appeared. Hiding just the tag in a diagnostic visit reduced the post-settle maximum to 22.8 ms. Hiding only the hint left 120.2 ms.

The real tag and its existing shadows now rasterise behind the opaque loading backdrop. A zero-opacity filter keeps that paint transparent and the native button stays inert. During the arrival the inert tag has no transition, so removing the loading filter cannot flash the tag. A preliminary injected style without that transition rule reduced the GPU gap to 28.3–37.5 ms in three visits but failed the invitation-visibility assertion. A first five-visit matrix then caught three late desktop tag reveals. On those visits the button enabled at settlement but Chrome could sample zero opacity for multiple frames as its 350 ms transition started. The arriving tag now stays visibility-hidden with its opacity set to one 8-bit alpha step. At settlement the first frame can paint it and the existing 350 ms fade continues. Four targeted desktop visits found a hit-testable button 16.0–23.0 ms after settlement and 33.3–37.0 ms maximum frame intervals afterwards. On the phone the tag appears at full opacity on the first frame after the fade.

I compared five cold visits per size with and without the renderer’s asynchronous room-compile wait. Both variants submitted the room programs up front and used the same preliminary tag warm-up. With `compileAsync` the median first visible frame was 1,745.1 ms on desktop and 1,641.6 ms on phone. With Chrome’s parallel-shader extension withheld, the synchronous submission path measured 1,446.1 and 1,453.7 ms. These were successive local batches. The delivery uses `renderer.compile` and lets the renderer use the submitted programs on its first draw.

## Browser evidence

The verifier opens a private DevTools pipe and a new browser profile under Windows TEMP for each viewport repetition. Each scenario gets a fresh browser context except the same-tab reload. A pre-document probe identifies the real head’s index buffer from the GLB and records draws against its bound vertex array. A visible room requires a completed render and nonzero effective opacity through the canvas’s ancestors. Head and tray visibility comes from the anchors published for the drawn camera. The probe checks the tag’s computed visibility, inert state and hit target. Trusted presses use Chrome input events.

The frame interval is measured between consecutive animation-frame samples, from the first visible room through 1,500 ms after settlement. “Post” is the longest interval intersecting the post-settle window. Times are milliseconds. The baseline recorder extended the existing sampler to cover this window. The first head-draw assertion failed on the original production build at both viewports. I also ran the final, unchanged verifier against a fresh production build of the application sources from `8bab24c`. It exited 1 at both sizes on the early-request check. The old code requested the GLB at 5,246.7 and 3,506.4 ms after navigation, after the first visible frame in each case. Neither first frame drew the head.

### Five consecutive cold visits per viewport

The median first visible frame came **202.2 ms earlier on desktop** and **6.6 ms earlier on phone**. Both clear the allowance of 800 ms later than baseline. The longest desktop post-settle frame in the five completed visits was **49.2 ms**.

| Viewport | Base first | Delivery first | Median change | Base longest | Delivery longest | Delivery post |
| --- | --- | --- | --- | --- | --- | --- |
| 1440 × 900 | 2,308.2 (2,016.1–3,130.2) | 2,106.0 (1,734.2–2,444.7) | -202.2 | 587.3 (562.2–736.0) | 50.1 (42.8–64.6) | 45.8 (39.6–49.2) |
| 390 × 844 | 2,206.8 (1,857.1–3,243.4) | 2,200.2 (1,765.8–3,646.2) | -6.6 | 145.8 (95.3–173.5) | 29.5 (23.2–74.7) | 21.7 (18.3–26.2) |

Values in parentheses give the observed range. Each numbered visit below used a fresh Chrome process and profile. The full acceptance run used Chrome 158.0.8127.38.

| Viewport | Visit | Base first | Delivery first | Base longest | Delivery longest | Delivery post |
| --- | --- | --- | --- | --- | --- | --- |
| 1440 × 900 | 1 | 2,016.1 | 1,738.4 | 562.2 | 42.8 | 40.0 |
| 1440 × 900 | 2 | 3,130.2 | 1,734.2 | 736.0 | 46.9 | 45.8 |
| 1440 × 900 | 3 | 2,127.7 | 2,106.0 | 587.3 | 51.9 | 39.6 |
| 1440 × 900 | 4 | 2,308.2 | 2,444.7 | 570.3 | 64.6 | 49.2 |
| 1440 × 900 | 5 | 2,992.3 | 2,214.3 | 692.1 | 50.1 | 49.2 |
| 390 × 844 | 1 | 3,243.4 | 2,566.6 | 135.4 | 33.9 | 18.3 |
| 390 × 844 | 2 | 2,206.8 | 1,765.8 | 173.5 | 23.2 | 23.2 |
| 390 × 844 | 3 | 2,149.9 | 3,646.2 | 145.8 | 29.5 | 19.5 |
| 390 × 844 | 4 | 1,857.1 | 2,200.2 | 157.4 | 74.7 | 26.2 |
| 390 × 844 | 5 | 2,426.6 | 2,099.2 | 95.3 | 25.2 | 21.7 |

### Phone opening, invitation and interruption

The hidden and first visible frames both submitted the head draw with its head and tray inside the viewport. Across five visits the phone requested the GLB 763.4–2,628.5 ms after navigation and drew it 23.8–33.1 ms before the first visible room. Every opening sample had yaw 17° and pitch −8°. The phone stayed at that heading through 1,400 credited ms, settled once at −13° and showed the dock entry there. The timing check compares every arriving heading and opacity with the independently reconstructed, frame-capped curve. The last sample at exactly 17° precedes the guide time because the first nonzero-opacity sample has already earned a frame.

| Visit | Tag, credited ms | Last 17°, wall ms | Turn, wall ms | Travel at 10% | Travel at 50% | Hold press | Turn press |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 916.9 | 1,382.6 | 1,817.2 | 0.4% | 52.7% | 17.0° | 0.4° |
| 2 | 900.0 | 1,369.3 | 1,814.1 | 0.4% | 50.0% | 17.0° | 0.4° |
| 3 | 900.0 | 1,375.3 | 1,815.3 | 0.4% | 50.0% | 17.0° | 0.4° |
| 4 | 900.0 | 1,344.4 | 1,859.2 | 0.4% | 50.1% | 17.0° | 0.4° |
| 5 | 916.3 | 1,383.3 | 1,817.3 | 0.4% | 49.9% | 17.0° | 0.4° |

The two press columns give the headings after a trusted pointer press in separate fresh visits. Each kept its heading within 0.5° and settled immediately. A third visit pressed the moving scene’s tag during the hold and opened Ask in every repetition.

### Desktop opening, invitation and interruption

Every desktop visit drew the head behind the transparent canvas and on the first visible frame. The hidden starting camera was 12° left of home. The first nonzero-opacity sample has already earned some time on the 900 ms fade. The invitation first became visible and hit-testable at settlement. Its separate upper bound is 100 ms from the controller’s report.

| Visit | Request | Hidden head draw | First visible | Turn | Full opacity after first | Tag after first settled sample | Heading after press |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 783.6 | 1,715.3 | 1,738.4 | 1,417.1 | 888.7 | 0.0 | -5.3 |
| 2 | 748.6 | 1,661.1 | 1,734.2 | 1,355.9 | 855.8 | 0.0 | -5.3 |
| 3 | 858.0 | 2,076.0 | 2,106.0 | 1,429.5 | 907.2 | 0.0 | -5.1 |
| 4 | 919.9 | 2,412.4 | 2,444.7 | 1,468.7 | 918.2 | 0.0 | -5.2 |
| 5 | 1,160.2 | 2,188.2 | 2,214.3 | 1,419.6 | 887.2 | 0.0 | -5.2 |

### Fault injection and skipped visits

All scenarios passed five times at each applicable size, across **40 desktop navigations and 50 phone navigations**. The verifier intercepts exactly one GLB request per fault case. Across the ten 3 s delays, the first robot frame followed the first settled sample by 237.8–559.6 ms. Each used the plain 12° arrival. Across the ten forced failures there was no robot draw or tag, and the phone retained its dock entry. CPU cases also cover project picking with an unavailable robot.

At both sizes, reduced motion and a same-tab reload kept the resting heading. A direct link to Copilot and Ask already open held their existing panel framing. Escape returned each camera to the resting desk. None entered the arrival stage. Each reported settlement once.

| Scenario | Desktop | Phone |
| --- | ---: | ---: |
| First visit and same-tab reload | 5/5 each | 5/5 each |
| Trusted press in the plain desktop turn | 5/5 | — |
| Trusted press in the phone hold, in the phone turn, and on the tag | — | 5/5 each |
| Ask already open, delayed GLB, failed GLB, reduced motion, direct Copilot link | 5/5 each | 5/5 each |

### Throttled network

One additional cold visit at each size used Chrome’s cellular 4G emulation with 40 ms latency, 8 Mbps down and 3 Mbps up. The early head draw and appropriate opening still passed at both sizes.

| Viewport | Base first | Delivery first | Base longest | Delivery longest | Base post | Delivery post |
| --- | --- | --- | --- | --- | --- | --- |
| 1440 × 900 | 2,770.8 | 2,162.0 | 755.5 | 60.9 | 755.5 | 52.1 |
| 390 × 844 | 2,109.8 | 2,209.7 | 153.7 | 24.1 | 153.7 | 24.1 |

To reproduce the complete browser run against a running production server, use the first command below. The second collects the throttled first visits.

```text
node scripts/verify-studio-arrival-browser.mjs --url=http://127.0.0.1:4335/studio --runs=5
node scripts/verify-studio-arrival-browser.mjs --url=http://127.0.0.1:4335/studio --runs=1 --first-visit --throttle
```

## Controller and page checks

The five initial CPU cases all failed against the old controller with a still-pending room and no robot request. The delivered suite checks the successful hidden robot draw on each layout, a long cold draw, asset readiness at 799, 800 and 801 ms, and the exact boundary when the file is absent. It exercises a late decoder through natural settlement, input and disposal. On the phone it checks all 64 headings, pitches, FOVs and opacity values at 15 fps, the invitation at step 18 and the sole settlement at step 64. A 640 × 360 layout with the head already in the resting frustum exercises the plain path with a healthy robot.

The in-memory mutations change the request order, move attachment past the clock or into the turn, move the deadline by one millisecond each way, charge the room’s cold draw to the wait, allow mid-turn decode, shorten the hold, use a one-sided turn, signal the tag early, ignore the resting head projection, suppress hold or turn interruptions independently, and duplicate phone settlement. Each mutation has to reach its named assertion. The previous desktop, camera, lens, scheduling and panel mutations still run.

### Assertions changed

- The former CPU assertion requiring zero imports and zero robot status changes until settlement now requires one concurrent request, a successful hidden draw for an on-time asset, and no attachment of a late asset during the turn. Both natural and interrupted settlement release the late work. The old early-import mutation became a late-fetch mutation. The cold-clock and panel-interruption substitutions now target the updated code paths.
- The renderer’s warm-up test formerly required compilation after the first room and robot renders. It now pins the calls before those draws, the specific post-path robot subtree, the full direct scene, the camera, the actual scene lights, the render target, its restoration and exactly two compilations.
- The skip fixture with Ask already open formerly reported ready on its first room-only draw even when its robot request had no result. It now requires a hidden draw at the final Ask framing, no report at 799 ms and one ready settlement at 800 ms without moving. The controller’s CPU event recorder also accounts for signal-driven removal directly. Native signal removal can bypass a JavaScript method override. The existing zero-listener assertion still runs.
- The page test keeps the tag inert through loading and the first part of arrival. Its new assertion enables it on the scene’s explicit fade-completion signal while the page still reports arriving. The watchdog boundary now checks 6,499 and 6,500 ms in place of 4,999 and 5,000.
- The old Chrome check required the robot request, draw and invitation all to follow settlement. The successful path now requires an early request and an identified head draw in the hidden and first visible frames. On desktop the invitation still waits for settlement. The phone checks the capped hold and cubic turn, invitations, interruptions and one report. Delayed files remain detached through settlement and failed files never produce a head draw. The old desktop motion, fade, input and skip assertions remain in the plain-arrival checks. The profiling option covers both layouts.

### Shared files

| File | Delivery lines | Purpose |
| --- | --- | --- |
| `components/studio/StudioExperience.tsx` | 48–49, 121, 571, 613 | Recovery limit, phone invitation state, scene callback and tag interactivity |
| `components/studio/StudioScene.tsx` | 26 | Forward the tag-ready callback through the mounted scene |
| `app/studio/studio-room.module.css` | 248, 253–271, 311–314, 319–322 | Preparation and reveal of the tag, and dock handoff during the phone turn |
| `tests/assistant/studio-experience.test.cjs` | 639–642, 671 | Early tag and recovery boundary |
| `lib/studio-contract.ts` | 47–48 | Optional `onArrivalTagReady` signal. The scene owns the frame clock and the page owns the button’s inert state, so the page needs one notification before settlement. |

The page uses its existing anchor channel for per-frame positions. The shared panel test needed no edits. The scene and its CPU verifier retain CRLF in Git. All changes stay within the dispatched paths.

## Repository checks

The baseline ran before the first source edit. Node was 24.21.0 and npm was 11.19.0. The browser used the delivery production assets from application commit `27353c6`. The report commit changes Markdown only.

| Command | Baseline at `8bab24c` | Delivery |
| --- | --- | --- |
| `npm run typecheck` | Exit 0, 0 diagnostics | Exit 0, 0 diagnostics |
| `npm run lint` | Exit 0, 0 warnings or errors | Exit 0, 0 warnings or errors |
| Serial Studio command below | Exit 0, 274 passed, 0 failed | Exit 0, 280 passed, 0 failed |
| `npm run test:assistant` | Exit 0, 171 passed, 0 failed | Exit 0, 171 passed, 0 failed |
| `npm run eval:assistant` | Exit 0, 17/17 fixtures, supported-topic recall@4 of 1 | Exit 0, 17/17 fixtures, supported-topic recall@4 of 1 |
| `npm run build -- --no-lint` | Exit 1 at National Park on the first attempt, exit 0 and 16/16 pages on the second | Exit 0, 16/16 pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | Exit 0, 31 files | Exit 0, 31 files |

```text
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

| All-route static JavaScript, bytes | Baseline | Delivery build served to Chrome | Change |
| --- | ---: | ---: | ---: |
| Raw | 1,734,999 | 1,736,953 | +1,954 |
| Gzip | 509,036 | 509,688 | +652 |
| Brotli | 432,522 | 433,126 | +604 |

The budget script compresses each static file separately and sums all routes. Actual bytes transferred on a Studio visit depend on the route and cache.

## Commits and remaining review

| Commit | Work |
| --- | --- |
| `633f95e` | Concurrent robot request, hidden preparation, bounded wait, phone clock and controller verification |
| `f23a81a` | Page invitation and recovery behaviour |
| `75f44e1` | Production Chrome verifier with actual head draws, interruptions, fault injection and skips |
| `8e4299f` | GPU profiling output for both arrival paths |
| `f91f3fb` | Desktop invitation timing and hit test |
| `27353c6` | Existing tag fade starts on the first settled frame |
| This report | Measured evidence and shared-file handoff |

The owner’s moving review of the opening composition and timings is still open. The phone measurements used Chrome at 390 × 844 CSS pixels and DPR 1 on this Windows machine. A physical handset and other GPUs were outside this run. The route move to `/` belongs to the home lane. Its production verifier can pass the new address through `--url=`.
