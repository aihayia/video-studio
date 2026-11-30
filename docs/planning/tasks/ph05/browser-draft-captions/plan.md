# Edit and export captions for a browser draft

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Approved in chat.

The New video screen exports a narrated MP4 from the saved scene stack. The assembler can already turn scene-relative caption cues into a WebVTT track. Add browser controls to prepare those cues and publish the track alongside the matching MP4.

## 1. Outcome and acceptance criteria

- Add, edit, and remove caption cues on a saved scene. Each cue has text and start and end times relative to the scene. Provide a starting cue from the approved narration that the user can split and retime.
- Reject empty text, overlaps, invalid times, and cues beyond the scene's current frame count. Reopening the draft restores saved cues.
- Export the saved captions as a separate WebVTT file on the same revision as the MP4. The exported-video player can show or hide the track and the user can download either file.
- Drafts with no cues still export an MP4. A failed or stale export leaves the last successful MP4 and any matching WebVTT available.

## 2. Proposed approach and integration

Store cues with the scene and reuse the draft revision check. Seed a cue with the exact approved excerpt and a duration bounded by the current scene and measured narration. Treat the seed as an editable estimate. Use the existing [assembler caption contract](../draft-preview-captions/plan.md) and its WebVTT conversion to place scene cues on the assembled timeline. Publish both files as one revision-bound bundle.

## 3. Execution steps

1. Test scene cue validation, saved edits, and revision conflicts.
2. Add the scene caption controls and include saved captions in export inputs.
3. Serve the matching WebVTT with the exported MP4 and connect the browser track and download.
4. Verify cues at a scene cut and confirm failure recovery and MP4-only export.

## 4. Expected files

| Area | Change |
|---|---|
| `scripts/video-draft.mjs` | Validate and save scene cues and publish the export bundle. |
| `scripts/draft-export.mjs` and `scripts/preview-editor.mjs` | Pass cues to the assembler and serve the matching WebVTT. |
| `editor/` | Edit scene cues and display export caption controls. |
| `tests/video-draft.test.mjs` | Verify editing, validation, playback, and downloads. |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| A scene has no captions | Export the scene without cues. |
| A scene is shortened past a saved cue | Identify the cue to fix before export. |
| Captions change during capture | Keep the preceding published bundle and report the revision conflict. |

## 6. Verification scenarios

1. Create cues in two scenes, reload the draft, and verify the saved text and times.
2. Export across a fractional-second scene cut and compare the active browser cues on either side.
3. Reject overlapping cues and a cue beyond the new scene duration. Verify that an old matching MP4 and WebVTT remain playable.
4. Export a draft with no cues and verify its MP4 download.

## 7. Execution results

Implemented per-scene caption editing and validation, including a seed from the approved narration and an editable split. The existing assembler converts saved cues to WebVTT, and the server publishes the MP4 and VTT together under one export revision.

The Chrome test verified restored cue edits, literal text escaping, the active caption on either side of a fractional scene cut, and the player track and sidecar download. It also verified that shortening a scene identifies the invalid cue while the earlier track stays available. API tests covered overlapping cues, MP4-only export, and preservation of published media after failed and stale exports.
