# PH02-T05 — Align the animatic's visual beats to narration

- **Phase** [PH02 — Database Index pilot](../README.md)
- **Authorization** The user asked to advance after the captioned animatic.

The captioned animatic has measured phrase boundaries. This task uses them to time when the scan finds its match, the lookup follows its branch, and the cost comparison appears.

## 1. Goal and acceptance

Key visual actions begin during the matching phrase. The six cuts, caption text, original scratch audio, and 90-second runtime are preserved.

## 2. Approach and integration points

Use absolute cue times in the Manim fixture and preserve the existing draft profile and Chromium caption compositor. Round actions to the next 0.2-second slot where useful so each segment spans whole frames and milliseconds.

## 3. Execution steps

1. Compare the caption starts to the native scene timeline.
2. Update the reveal and movement times and rerender the native and captioned animatics.
3. Inspect decoded frames at the updated beats and verify the export structure.

## 4. Files

Update `fixtures/database-index/native.py` and this task record. Regenerate the existing animatic exports under `.local-render/database-index/`.

## 5. Exceptions

Scratch timing is specific to the current recording. The final voice will need another sync pass.

## 6. Verification

Compare frame activity around representative caption starts and confirm the exported video length, frame count, and AAC packet hash.

## 7. Execution results

- Retimed scan start, match highlight, scan continuation, tree construction, branch selection, leaf match, row reference, total reveal, cost graph, and write trade-off in Manim. The index lookup now shows order `42` before revealing `84.00` on the corresponding phrase.
- Verified 13 decoded picture changes against the WebVTT. Their scheduled starts are 2–197 ms after the corresponding cue starts. The two frames sampled immediately before each scheduled beat were stable, and visual activity was present within the next six frames.
- Regenerated `.local-render/database-index/database-index-captioned.mp4`. FFprobe confirmed 1,350 video frames at 15 fps and exactly 90 seconds of video and audio, both starting at zero. The captioned AAC packet hash matches the native animatic. Both existing tests passed.
- The audio is still the scratch read. Cleared narration, phone review, and production-size export remain pending. Changes are uncommitted because the daily branch script refused to switch with existing working-tree changes.
