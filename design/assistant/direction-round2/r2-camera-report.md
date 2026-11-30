# Round 2 camera lane

30 November 2026. Branch `OwenC05/r2-camera` started at `0001ddc`. The implementation and tests were verified at `da02128`.

The controller now takes project framing and arrival from scene props. The focused controller verifier passes all 100 tests, up from 12 of 86 on the untouched branch. The four lines for the robot-look import, creation, per-frame update and disposal match the base, including the nested options read.

## Camera behaviour

| Scene state | What the visitor sees |
| --- | --- |
| Open a docked rail | The fixed eye turns toward the chosen monitor over 700 ms. Its centre lands halfway across the exposed room and 47.5% down the host. The rail width uses the smaller of `36rem` at the computed root font size and 44% of the viewport width. Vertical FOV fits the monitor within 30–58°, and room brightness reaches 90%. |
| Open a stacked rail | The shared sheet media query moves the monitor above the sheet. The camera aims directly at the monitor and shifts the picture up. Its centre sits 4% of the host height plus half the fitted monitor height below the top. Vertical FOV is 40–74° and room brightness stays at 100%. Resizing the host or rotating the viewport recomputes the fit and the lens offset in current CSS pixels. |
| Open the forward screen | The selected monitor lands at 50% across and 49% down the host. The FOV eases to 34° on desktop or 46° on a compact viewport. The room reaches 50% brightness. |
| Switch variants with a sheet open | The camera eases from the last drawn yaw, pitch, FOV and lens shift to the new framing over 650 ms. The new variant supplies the dim level immediately, as in the prototype. |
| Move to a neighbouring project | The same 650 ms turn starts at the drawn pose and ends on the newly selected monitor. The fixed eye and the visitor’s stored heading stay in place. |
| Close the sheet or clear the framing prop | The view returns to the visitor’s yaw, pitch and layout FOV, the lens recentres, and full room brightness returns. A full close takes 700 ms. A reversal during opening takes the corresponding fraction of that duration. A selection with absent or null framing leaves the camera under visitor control. |
| Open Ask | Ask takes the camera, clears the project lens shift and uses its existing focus, FOV and dim. If the page still supplies a framed selection when Ask closes, that monitor regains focus. Closing both restores the visitor’s pose. |

Reduced motion snaps to the requested framing. A project or Ask already open at first ready gets its framing on the first draw.

## Arrival and projection

The first visible, nonzero, successfully drawn room frame starts the arrival clock. The desktop yaw moves from −16° to −4° and the phone yaw from −25° to −13°. Both starts fit the authored bounds of −38° to 58°. The 12° offset, 1,400 ms duration and cubic ease-out live in `view-config.ts`. Natural completion reports the settle after drawing home. An absent or false arrival prop, reduced motion, or an already open project or Ask reports the settle on the first ready frame.

Trusted pointer, keyboard, wheel, click, input and viewport scroll events, and fresh view commands, interrupt the move. Input on HTML controls also counts. A project or Ask takes over from the last visible heading, and closing it restores that heading. I used the same hold-in-place behaviour for a live motion opt-out or suspension. Resizing preserves the running clock. Later prop changes and context restoration cannot replay it. The existing context-loss path releases the controller and reports the room unavailable. A failed first draw emits no settle callback. A settled camera returns to on-demand rendering as soon as independent visible robot motion also stops.

The lens translates a full-size projection. Picking already raycasts through its inverse, robot anchors project through it, and the robot visibility test uses it to build the frustum. The post chain already uses that inverse for depth reconstruction and the forward projection for the live scissor. The resize defect was in the controller’s offset cache. At the same aspect and fractional shift, a 390 × 780 host resized to 420 × 840 kept the old pixel dimensions. The controller now refreshes the offset when either dimension changes.

The verifier clicks the projected centres of all three production monitor meshes across both variants and five layouts. A shifted-lens fixture also checks a hit at the displaced centre and a miss at the old centre. It places the real robot at opposite edges where centred and shifted frusta disagree, compares both anchors and their scale in host pixels, reconstructs the head in world space through the post uniforms, and checks the live scissor encloses the anchors.

## Checks

Native Windows, Node `v24.21.0`, npm `11.19.0`, locked dependencies and `NEXT_TELEMETRY_DISABLED=1`. Build and type generation ran sequentially in this worktree. Counts below are pass / fail for checks that emit test counts.

| Command | Base exit | Base result | Final exit | Final result |
| --- | ---: | --- | ---: | --- |
| `npm ci` | 0 | 396 installed, 397 audited | 0 | 396 installed, 397 audited |
| `npm run typecheck` | 0 | 0 errors | 0 | 0 errors |
| Serial Studio command below | 1 | 165 / 80 of 245 | 1 | 253 / 6 of 259 |
| `npm run test:assistant` | 1 | 139 / 20 of 159 | 1 | 139 / 20 of 159 |
| `npm run eval:assistant` | 0 | 17 / 0 fixtures | 0 | 17 / 0 fixtures |
| `npm run lint` | 0 | 0 errors, 2 warnings | 0 | 0 errors, 2 warnings |
| `npm run build -- --no-lint` | 0 | 16 of 16 static pages generated | 0 | 16 of 16 static pages generated |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 30 JS files measured | 0 | 30 JS files measured |

The Studio command in both runs was

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

The combined assistant CI step exits 1 at `npm run test:assistant` in both trees. I also ran `npm run eval:assistant` independently in each tree. The two lint warnings both concern font loading at `app/studio/StudioShell.tsx:197`.

| All-route static JS | Base bytes | Final bytes | Change |
| --- | ---: | ---: | ---: |
| Raw | 1,737,292 | 1,738,946 | +1,654 |
| Gzip | 509,624 | 510,223 | +599 |
| Brotli | 433,338 | 433,825 | +487 |

The all-route command measures the generated files. The production build reports 135 kB first-load JS for `/studio` in both revisions.

### Isolating the controller baseline

The focused command was `node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs`.

| Revision or fixture | Exit | Pass / fail | Observation |
| --- | ---: | ---: | --- |
| Untouched base, measured within the serial Studio matrix | 1 | 12 / 74 | 73 cases reject the robot-look import. The click mutation test fails its setup before it can exercise the missing guard. |
| Base controller with the recording look fake alone | 1 | 67 / 19 | The harness window lacks `location`. Evaluating `window.location.search` throws before the fake can construct a look. The healthy-robot cases consequently see an unavailable attachment. |
| Base controller with the fake and a browser-like empty `location.search` | 0 | 86 / 0 | All original assertions execute successfully. |
| Final controller and verifier | 0 | 100 / 0 | The new coverage includes the robot-look lifecycle, framing, resize, shifted-lens consumers, arrival, cancellation and scheduling. |

The 19 intermediate failures comprised seven G2 cases covering late attachment, data replacement, scheduling, picking and three feedback checks. The other twelve were R1 cache, R2 warmup and post fallback, R3 layers, R4–R5 assistant framing, both R6 loop cases, R8 frame cost, R7 anchors, R8 contact shadow and R10 head placement.

### Failures outside the camera lane

- `verify-motion.mjs` has four failures in both runs. The old idle roll assertion measures 0°, gaze reaches 14.043° yaw and 9.481° pitch against 14° and 9°, the post-settle tray position differs, and the old presenting test expects a tray tilt where it measures 0°. Motion owns these checks.
- `verify-robot.mjs` has two failures in both runs. Settled adoption and suspended waiting/no-match both assert the previous tray pose. Look owns this verifier and shares the tray contract with motion.
- The assistant suite has 20 failures in both runs. Nineteen experience-harness cases lack `window.dispatchEvent`. The shell harness lacks React’s `useEffect`. The shell lane owns the page wiring and those harnesses.

## Assertion and commit record

Every original behavioural assertion was retained. The existing click mutation runner now serves the new camera tests as well. Three setup checks moved into that helper. It still asserts that the source contains the mutation text and that exactly one test ran. Its positive replacement-count check generalises `removedGuards > 0` to `replacements > 0`. The two original click mutations still require the same failing case, selection, expected value and assertion operator.

Eleven additional in-memory mutations exercise an assumed 16 px rem, an ignored variant change, stale lens dimensions, centred picking, centred anchors, centred culling, centred post depth, linear arrival easing, missing arrival frames, duplicate settle and late panel interruption. Each must reach its specific behavioural assertion. A separate source check excludes both window globals and the old sheet event.

| Commit | Change |
| --- | --- |
| `d54ca83` | Record robot-look calls and restore the controller verifier’s browser fixture. |
| `23135ed` | Drive both project framings from props and verify the shared projection. |
| `abf81d4` | Implement the interruptible one-shot arrival and forward the latest settle callback. |
| `da02128` | Add the camera mutation checks and reuse the click mutation runner. |
| This report commit | `docs(studio): record round 2 camera verification` |

Under `components/studio/`, the changes are confined to `StudioScene.tsx`, `scene/controller.ts`, `scene/view-config.ts` and `scene/verify-controller.mjs`. The only additional file is this requested report. The controller and verifier retain CRLF throughout. The adapter, view configuration and report use LF.

The page lane still needs to pass the new props and own the room fade and per-visit state. Browser/device interaction, rendered pixels, frame times and owner review of the moving arrival remain open at integration. This lane ran the CPU verifier and the production build. It used no dev server.
