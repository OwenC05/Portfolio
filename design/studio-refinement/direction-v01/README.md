# Studio refinement: direction round 1

19 November 2026. Concept frames for refining the studio and for turning the assistant into animated, holographic UI around the robot. Owen asked: "can we use higgsfield to refine the whole studio? it feels clunky and unimpressive right now", and for the chat and retrievals to float around the robot in glass windows.

**Status: direction chosen, frames are concepts.** On 19 November 2026 Owen chose the night studio (B), cyan holograms and the 2.5 MB scene cap: "I really like the look of the darker night studio, cyan hologram, finished room. yes raise the limit." Frames 07 and 08 combine those choices as north-star targets. The build plan is [`../plan-v01.md`](../plan-v01.md). The frames themselves are not production assets.

Comparison board: `board.html`, published privately at https://claude.ai/artifact/6HLoEmLk6NdmDCokeAa4qc.

## Inputs

- `00-current-preview.jpg`: `design/assistant/robot/integration/verification-g4-v04/native-dpr2-neutral.png`, downscaled to 1920 × 1200 with the site's HTML panels (name, navigation, project list, ask and look controls) blurred before upload.
- Robot reference: `design/assistant/robot/higgsfield-concepts/selected-a-v01/outputs/01-three-quarter.png`.

## Frames

Nano Banana Pro through the Higgsfield MCP, 2K, 16:9 (06 and 08 are 9:16). 2 credits each, 16 in total. The full-size PNG originals stay in the Higgsfield library under these job IDs. The JPEGs here are downscaled to 2000 px wide (06 and 08: 1120 px wide).

| File | Higgsfield job | Made from | Brief |
|---|---|---|---|
| `01-room-a-polished-after-hours.jpg` | `d7bd1cde-4c8b-4f2e-9611-aea37eebda71` | 00 | Same camera and objects; baked-light look, warm practicals, screen glow, gentle bloom |
| `02-room-b-night-studio.jpg` | `9d7eaed2-e375-495e-b13b-3ebe20313a01` | 00 | Darker, screen-lit, warm LED strips, haze, shallow depth of field |
| `04-assistant-sources-amber.jpg` | `967bf52e-2979-421c-a39c-4943976a857a` | 00 + robot reference | Camera pushed in; four amber glass source cards orbiting the robot, chat window to its left |
| `03-assistant-searching-amber.jpg` | `2169753b-8c07-4b4c-b0ea-9788e50f4663` | job `967bf52e` | Searching beat: progress bar, input field, ring of light above the tray |
| `05-assistant-sources-cyan.jpg` | `e9685041-b853-4cc1-9ab7-ced6221777e3` | job `967bf52e` | Frame 04 with cyan-teal holograms; robot and room stay warm |
| `06-assistant-phone-amber.jpg` | `293dfb0c-9795-4a7f-9438-0811362f6f18` | job `967bf52e` | Portrait phone layout with a bottom glass chat sheet |
| `07-north-star-night-cyan.jpg` | `02890a45-f753-4fdd-8586-10f8b15d8cc3` | jobs `e9685041` + `9d7eaed2` | **North star, desktop.** Frame 05 relit to the night studio of frame 02 |
| `08-north-star-phone-night-cyan.jpg` | `1ef957a7-9278-40ac-9bf5-3915d0d2896a` | jobs `293dfb0c` + `e9685041` + `9d7eaed2` | **North star, phone.** Frame 06 in cyan, with a night-studio background |

## Known artefacts

- Text on the monitors and holograms is the model's and partly garbled. The build keeps the site's real copy.
- Frames 03 to 06 add a ceiling truss, a second light bar and a shelf plant, and enlarge the robot and its tray. These are not proposals.
- Card passages are placeholder text.

## Decisions

| Choice | Decision (19 November 2026) |
|---|---|
| Room mood | B, night studio |
| Hologram colour | Cyan; the robot stays warm |
| Lighting bake | On the finished Studio v2 full-kit room (Track 2) |
| Scene cap | Raised to 2,500,000 encoded bytes |

See [`../plan-v01.md`](../plan-v01.md) for the build plan.
