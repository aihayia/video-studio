# Assemble and export a saved browser draft

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Approved in chat.

The browser can preview one saved scene with independent background, Manim, and live web layers and a local voice take. Add a draft-level export that combines these scenes in storyboard order into one narrated MP4.

## 1. Outcome and acceptance criteria

- Export the exact saved draft revision from the browser. Show which scenes need a current visual preview or narration before starting.
- Preserve saved scene order, frame counts, layer stacking, and narration start times. The first scene starts at frame zero and the next begins exactly after the prior scene's last frame.
- Play and download the completed 360 × 640, 15 fps draft MP4. Compare selected export frames with the scene browser preview.
- Keep the last successful export available after a failed or stale export attempt.

## 2. Proposed approach and integration

Use the saved scene preview as the export input. Share the layer markup, frame seek, and stacking rules with the browser preview. Capture the scene frames with Chromium after the web layers and Manim have finished drawing the requested frame. Reuse saved Manim artifacts during export.

Adapt the existing [draft assembler](../../../../../scripts/assemble_draft_preview.py) to join the captured pictures and voice takes at frame-accurate cut points. Use the draft's revision check before publishing a completed bundle. Keep caption generation and timeline reordering as separate work.

## 3. Execution steps

1. Test export eligibility and identify missing or stale inputs by scene.
2. Share scene rendering between preview and capture, then assemble the captured scenes with narration.
3. Add export progress, playback, and download to the draft page.
4. Verify the output and rerun the existing editor checks.

## 4. Expected files

| Area | Change |
|---|---|
| `editor/scene-visuals.jsx` and scene runtime | Share the layer composition and frame-ready behavior. |
| `scripts/video-draft.mjs`, preview server, and export modules | Validate the saved revision, capture frames, assemble, and publish downloads. |
| `editor/new-video.jsx` | Show readiness, export status, playback, and download. |
| `tests/` | Verify a two-scene draft and failed or stale export recovery. |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| A scene lacks a current preview or voice take | Name the scene and the missing input before starting work. |
| A saved layer fails during frame capture | Identify the affected scene and keep the last successful MP4. |
| The draft changes during export | Preserve the published bundle and report the revision conflict. |

## 6. Verification scenarios

1. Export two scenes with different backgrounds, overlapping live web and Manim, and distinct narration takes.
2. Check frames immediately before and after the cut, alpha stacking, and both narration start times.
3. Fail a capture or save an edit during export. Verify the earlier MP4 remains playable.

## 7. Execution results

Implemented draft readiness checks, shared scene capture, frame-accurate narrated MP4 assembly, and a player and download on the draft page. Saved export metadata records the exact draft revision used for the capture.

Chrome rendered a two-scene draft with a real transparent Manim artifact and a live web layer that changed on the last frame before the cut. The exported frames matched sampled preview colors, the cut occurred between frames 14 and 15, and distinct narration tones played in the expected scenes. API tests verified that failed and stale attempts preserved the previous export. The four existing draft assembler tests passed.
