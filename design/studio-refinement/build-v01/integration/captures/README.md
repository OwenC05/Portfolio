# Track 1 integration polish: "after" captures

Production build of `OwenC05/sr-polish` (`next start -p 4216`), captured on 2026-11-20 with
`EXT=jpeg node design/studio-refinement/build-v01/render/method/capture.mjs <here> after 4216`.
Compare these with root's "before" set in `C:\Users\Owenc\.claude\jobs\a66060f9\tmp\int-captures\`.
The `after-capture.json` file records the canvas hooks for each frame. The browser was Chrome on ANGLE / Intel UHD (D3D11).

The extra sizes (720 × 900, 1180 × 820 and 844 × 390) came from a scratch variant of the same script that uses the same helpers from `studio-cdp.mjs`. The two touch-shaped windows had touch emulation turned on, so `(pointer: coarse)` matched. Their hooks and the stage's layout decision are in `after-extra-sizes.json`.

## What changed, per fix

| Fix | Where to look | Before | After |
| --- | --- | --- | --- |
| 1. Tethers crossed the robot | `after-desktop-ask`, `after-phone-ask`, `after-laptop-half-ask`, `after-tablet-ask` | Threads to cards above the robot ran from the tray straight up across the visor and body. | Threads run along the tray rim to the side of the body, then climb beside it. None crosses the head or body. Threads to cards beside the robot keep their single curve. |
| 2. Loop ran with the robot off-screen | `after-phone-idle` and `after-capture.json` | Phone idle stayed `continuous`, drawing the robot pass every frame with the robot outside the frustum. | Phone idle is `on-demand`: 11 draws and 11 triangles once settled. Desktop idle and Ask stay `continuous` with the robot in view, and so does phone Ask once the camera turns to it. |
| 3. White bar (root chose option C) | `after-desktop-idle`, top band | The ceiling pendant's emitter clipped to white: about 250/250/251 (sRGB) at x 1100–1500, y 82–88 (display-scaled desktop idle). | It reads as a cool tint: about 231/236/243 at the same place. Its SpotLight and haze are unchanged. The shelf and desk LED strips are unchanged too (about 252/241/215 and 250/238/206). |
| 4. Projector read as a solid | `after-desktop-ask-robot-crop`, `after-phone-ask-robot-crop` | A frosted cylinder: 181/215/217 at crop (760, 1450), 114/165/170 at (760, 1400), 192/223/225 at (520, 1450). | A beam with a steep fade and soft rays: 13/24/25, 6/4/3 and 8/23/24 at the same points. The ring and foot stay bright (209/220/218 before, 190/192/187 after at (760, 1520)), so they still bloom when presenting. |

The pixel values for fixes 3 and 4 were sampled from a capture of the same pendant and projector code (commits 62de5e6 and 5482301). The later review-finding commits don't touch either.

## Review findings shown here

- **Finding 2: one compact rule** (`width <= 640` or `width / height <= 9/10`) on both sides:
  - **`after-laptop-half-*` (720 × 900):** compact. Phone framing (FOV 64 at idle, 48 in Ask) with the bottom sheet, and the stage orbits above the sheet. Before, this window got phone framing with the desktop chat over the robot. Idle is `on-demand` because the phone pose leaves the robot out of shot.
  - **`after-tablet-*` (1180 × 820, coarse pointer):** not compact. Desktop framing (FOV 58, then 40) with the floating chat window. Before, a coarse pointer gave it the bottom sheet over desktop framing.
  - **`after-phone-landscape-*` (844 × 390, coarse pointer):** not compact, so desktop framing and the chat window. The scene and the overlay now agree here too. The layout doesn't fit, though. Four desktop-size cards (about 216 × 214) can't share 390 px of height, so they overlap one another and cover the robot. This is left for root's look pass (see the report).
- **Finding 4: first placement.** The captures open Ask from the default view, which can orbit at once, so they look the same as before. The turned-view case is covered by `tests/assistant/holo-stage.test.cjs`.
