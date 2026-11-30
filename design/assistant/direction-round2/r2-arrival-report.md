# Round 2 studio arrival

30 November 2026. Branch `r2-arrival` started at `b14f70d`. The room now turns from its authored left heading to its home heading on a first visit. Chrome passed five consecutive runs at each viewport.

## What blocked the arrival

The first draw supplied both the left-hand picture and the old clock origin. On the base desktop build its callback took 1,775.9 ms. The 1,400 ms turn had already expired at the next callback. On the phone the first draw took 1,295.8 ms and consumed almost all the cubic ease-out. Chrome measured 19 synchronous WebGL `getProgramInfoLog` calls over 4 ms during each cold draw. They occupied 1,377.1 ms on desktop and 979.2 ms on phone.

The second stall occurred in the first animation callback that drew the attached robot. It took 654.0 ms on desktop, including 556.6 ms in six `getProgramInfoLog` calls. On phone it took 133.2 ms, including 35.8 ms in one such call. In the installed Three.js renderer, first material use asks for the linked program's diagnostics. The timings measure how long those WebGL calls held the main thread. The rest of each callback also includes drawing and the controller's material warm-up.

**Decision for point 4.** The controller releases the robot import, fetch, decode, attachment and first material draw after it reports the natural or interrupted settle. The room can present its first visible frame as soon as its own render is ready. The camera draws the bounded left heading with zero canvas opacity, takes its clock origin on the following animation frame, then credits up to 50 ms per frame. The 12° turn and the 900 ms fade use the same elapsed time and cubic ease-out. The former 55% opacity hold and the wrapper's separate fade are gone. The scene owns the canvas opacity, so the page–scene props and the anchor channel keep their existing signatures.

**Decision for point 7.** The page recovers at 5,000 ms after readiness. At 15 fps there is one clock-start interval and 28 intervals earning 50 ms each. That takes about 1,933 ms of wall time. The extra time covers uneven scheduling. An interruption immediately gives the room full opacity and keeps the last drawn heading. A skipped arrival shows the room in place. The loading phone dock retains its keyboard path into Ask.

## Production browser evidence

The committed check drives local headless Chrome 158.0.8127.38 through a private DevTools pipe. Each viewport repetition gets a fresh browser process and temporary profile. Each scenario has an isolated context except the same-tab reload. A probe installed before document scripts samples the drawn canvas heading, the opacity of the canvas and its ancestors, both HTML invitations and the page state on each animation frame. A mutation observer counts the controller's settlement marker written beside its callback, as well as the page's transition to settled.

Times below are milliseconds from navigation, except the longest frame interval. First visible means the first sample containing a drawn room with nonzero effective opacity. The phone's robot column is the first successful render with the robot attached. Its home heading places the robot off screen, so its invitation column measures the phone Ask button. The base rejected both viewport checks on intermediate headings.

| Revision and viewport | First visible room | Longest interval during turn | Full opacity | First settled sample | First robot frame | First tag / phone Ask |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Base, 1440 × 900 | 2,717.5 | 23.3 | 3,488.8 | 2,714.1 | 3,488.8 | 3,488.8 |
| Fixed, 1440 × 900 | 2,282.9 | 72.0 | 3,270.9 | 3,739.2 | 4,649.0 | 4,649.0 |
| Base, 390 × 844 | 2,189.9 | 23.9 | 2,543.1 | 2,189.9 | 2,541.6 | 2,189.9 |
| Fixed, 390 × 844 | 3,072.1 | 108.5 | 3,915.1 | 4,453.4 | 4,813.4 | 4,453.4 |

On the base, the longest interval covers a turn that jumped 12° in one step. Desktop recorded zero intermediate headings, and phone recorded one. On the fixed build, the robot's first draw still cost 815.8 ms on desktop and 113.2 ms on phone, entirely after the turn. Its GLB request began after the controller's settle notification in every successful run. Load times vary across cold browsers.

### Five consecutive runs

Every row passed a natural arrival, a trusted midway pointer press, reduced motion, the Copilot deep link and a same-tab reload. Each phone run also focused the HTML Ask entry and opened its dialog while the room was still loading. All 55 navigations passed. The check requires at least 20 intermediate headings, 1,300 ms between the first and last changes, and a maximum step of 3°. It compares each intermediate opacity with the expected 900 ms cubic fade, requires full opacity before home and checks both settlement signals. Every post-press heading stayed within 0.5° of the heading captured by the trusted event. The press and final headings matched to the displayed tenth of a degree.

| Run | Viewport | Intermediate headings | First to last change (ms) | Max step (°) | Longest frame interval (ms) | Held yaw (°) | Press to full opacity (ms) | Result |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 1440 × 900 | 48 | 1,440.1 | 1.2 | 58.2 | -5.3 | 30.0 | Pass |
| 1 | 390 × 844 | 84 | 1,399.8 | 0.4 | 22.3 | -14.3 | 12.6 | Pass |
| 2 | 1440 × 900 | 54 | 1,416.9 | 0.9 | 55.2 | -5.4 | 17.9 | Pass |
| 2 | 390 × 844 | 84 | 1,399.5 | 0.4 | 21.2 | -14.3 | 14.3 | Pass |
| 3 | 1440 × 900 | 51 | 1,387.1 | 1.2 | 74.7 | -5.3 | 17.6 | Pass |
| 3 | 390 × 844 | 84 | 1,399.1 | 0.4 | 17.7 | -14.2 | 20.6 | Pass |
| 4 | 1440 × 900 | 53 | 1,411.4 | 1.1 | 59.9 | -5.2 | 20.1 | Pass |
| 4 | 390 × 844 | 84 | 1,400.4 | 0.4 | 18.7 | -14.3 | 18.2 | Pass |
| 5 | 1440 × 900 | 54 | 1,432.2 | 1.2 | 69.1 | -5.1 | 22.5 | Pass |
| 5 | 390 × 844 | 83 | 1,383.9 | 0.4 | 18.7 | -14.3 | 12.8 | Pass |

### Main-thread timing boundary

The paired fixed recording also caught one 60.5 ms room-only callback on phone, inside a 62 ms Chrome long task. It was the first change of heading. The robot had neither been requested nor attached, and none of the instrumented WebGL calls in that callback exceeded 4 ms. The desktop's longest callback during that recording was 14.0 ms.

To investigate, six further cold visits used Chrome's renderer timeline, per-thread CPU times, V8 sampling and timing of every WebGL2 method. The desktop's longest arrival callback took 11.3 ms wall time. The five phone maxima were 8.7, 13.7, 13.8, 16.2 and 14.0 ms. Those phone callbacks used 7.7–12.5 ms of renderer-thread CPU time and included normal scene transforms, material uniforms and drawing. Chrome recorded zero 50 ms long tasks during those six turns. The earlier 60.5 ms callback did not recur and its cause remains unassigned. The robot/shader exclusion is verified. A strict one-display-frame upper bound for every room callback remains open.

The browser commands were

```sh
node scripts/verify-studio-arrival-browser.mjs --runs=1 --first-visit --profile-gl
node scripts/verify-studio-arrival-browser.mjs --runs=1 --profile-gl
node scripts/verify-studio-arrival-browser.mjs --runs=5
```

The first command exited 1 at both viewport assertions on a production build from an archived `b14f70d`. The latter two exited 0 on the fixed production site. All servers used port 4331 and were stopped. The private Chrome processes were closed. Raw outputs, including the CPU traces, are under `%TEMP%\portfolio-r2-arrival-f428ac3b` on the verification machine.

## Controller and invitation checks

Before the timing change, all four new CPU cases failed against the rename-only commit. The 1,600 ms cold draw consumed the turn, a 650 ms mid-turn draw advanced the wall clock, the first 15 fps step overshot, and the robot imported during the turn. On the fixed controller, the first draw earns zero time, the 650 ms draw earns 50 ms and the following 16 ms earns exactly 16 ms. At 15 fps the verifier checks all 28 headings, all 28 opacity values, the draw count and the sole settlement. It also checks that both natural and interrupted arrivals start one robot load after the callback.

Five additional in-memory mutations charge the cold draw, remove the step cap, give the fade a wall clock, replace the 50 ms cap with 49 ms, and start the robot early. Each must reach its named failing assertion. The existing mutations for cubic easing, continuous scheduling, duplicate settlement and panel interruption still run.

The mesh and tag now request robot attention independently. The mesh's existing non-touch hover qualifies the tag's linked paint. The tag shares the same CSS rules for its background, text, border, shadow and dot as its own hover and keyboard focus. Hidden and inert tags are excluded. In a supplemental desktop Chrome check, a real pointer moved from the tag onto the robot and back into the room. All six computed paint properties matched on the tag and robot and returned to their idle values after leaving.

### Assertions changed or removed

- The look verifier's three URL cases now construct the actual fixed look for each old query. They check the sole runtime export, toon head, hidden tray, both lamp eyes and their intensity, visible pupils and highlights, the halo, light, tip and six uniquely named hulls. This replaces equality against a frozen options object that every query returned and the constructor ignored.
- The controller's look fake previously asserted one URL read and the forwarding of its result as a fourth argument. Its `location.search` getter now throws on access, and the verifier checks exactly three constructor arguments, with the same asset, scene and live layer. Update, attention, clock, release and fault assertions retain their original expectations.
- The motion verifier's fixed `{ sync: true, ringless: true }` metadata check now requires the unused flag export to be absent. The existing real-rig shared-beat and fixed-tray checks still exercise the chosen behaviour. Shader, node and attachment-fault assertions follow the renamed identities. The six hulls still borrow their parent geometries and now also require distinct names.
- The previous arrival verifier sampled widely spaced wall-clock timestamps and expected exactly five draws. It now supplies contiguous steps of at most 50 ms, including 1,399 ms, and requires a draw for every requested step despite the 4 Hz idle throttle. Both layouts retain the same exact cubic heading, pitch, FOV, fixed eye, resize, on-demand and single-callback checks. Pending and interruption fixtures advance through the clock-start frame so they interrupt an actual moving pose. The frame harness also drains promise reactions after drawing, when the deferred import can begin.
- The page's old 3,000 ms recovery assertion now checks both sides of the 5,000 ms boundary. The original tag focus, anchor placement, unmount, input return and assistant modality assertions remain. Added checks exercise independent pointer sources, visible and inert tag state, and the shared paint rules.

## Repository checks

Native Windows, Node 24.21.0, npm 11.19.0, Next.js 15.5.29, React 19.3.1 and Three.js 0.187.0. The base column comes from this worktree on the untouched `b14f70d`. All commands in this table exit 0. The production build and type generation run sequentially.

| Command | Base | Delivery |
| --- | --- | --- |
| `npm run typecheck` | 0 diagnostics | 0 diagnostics |
| `npm run lint` | 0 ESLint warnings or errors | 0 ESLint warnings or errors |
| Serial Studio command below | 270 passed, 0 failed | 274 passed, 0 failed |
| `npm run test:assistant` | 169 passed, 0 failed | 171 passed, 0 failed |
| `npm run eval:assistant` | 17/17, recall@4 1.0 | 17/17, recall@4 1.0 |
| `npm run build -- --no-lint` | 16/16 static pages | 16/16 static pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 31 files | 31 files |

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

| All-route static JS | Base bytes | Delivery bytes | Change |
| --- | ---: | ---: | ---: |
| Raw | 1,734,732 | 1,734,999 | +267 |
| Gzip | 508,820 | 509,030 | +210 |
| Brotli | 432,577 | 432,542 | −35 |

The build rounded first-load JS for `/studio` to 135 kB on the base and 136 kB on delivery. The budget command sums independently compressed files across routes.

## Commits and remaining review

| Commit | Change |
| --- | --- |
| `f9cd37e` | Rename the look module and exports, remove unused options and rig flags, and give each outline hull a unique name. |
| `1fdfda7` | Pace camera and fade on presented frames, defer the robot and extend the recovery limit. |
| `5f30217` | Link the tag's hover paint to the robot and verify both attention sources. |
| `4c139d6` | Add the production Chrome check and verify the fixed look across both eyes, pupils and highlights. |
| `bc8cff6` | Preserve pre-ready keyboard access to phone Ask and exercise the open-before-ready skip in Chrome. |
| Report commit | Record measurements, assertion changes and the verification boundary. |

The owner still has the visual decision on the moving arrival. The 390 × 844 runs use a Chrome viewport on Windows. Physical phone GPU and display timing remain unmeasured.
