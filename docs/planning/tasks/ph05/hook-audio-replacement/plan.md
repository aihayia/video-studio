# PH05-T11 — Replace the Hook narration

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** WAV-based Hook narration replacement confirmed in chat.

The Database Index pilot plays and exports narration from the selected preview MP4. Add a Hook scene control to save a local recording as its narration and hear the same take after reopening the editor or exporting the saved revision.

## 1. Outcome and acceptance criteria

- Select a local WAV take and save it as a new revision. Reload the editor and hear it in the Hook. Export that revision from the browser and CLI and hear the same take in the MP4.
- Keep the Hook's existing frame range and the next scene's start frame. Apply any saved Hook trim to the replacement audio and preserve the project's saved caption text and timing.
- Support narration replacement alongside a separately rendered Hook picture. Restore original narration independently of the selected picture.
- Reject an invalid upload or stale save and keep the previously playable revision.

## 2. Proposed behavior and integration

Extend the revision-checked store in `scripts/editor-project.mjs` with an optional Hook audio artifact reference. Existing projects without the reference use the original audio. Publish the reference after validating the upload and preparing playable media. Recheck the expected revision at publication.

Accept a PCM WAV of up to five seconds and 16 MiB. Start it at the first Hook source frame and pad the remainder with silence. Reject longer takes with a message that includes the allowed duration. The upload replaces the Hook audio across that source range. Caption edits remain available through the existing subtitle controls.

Use FFmpeg to splice the replacement into the pilot audio and remux it with the selected picture while copying the video stream. Store the take independently and identify the combined preview by both saved artifact references so picture edits and narration edits can coexist. Prepare the matching media before publishing changes to either selection while replacement narration is active. Use that same immutable media in `scripts/preview-editor.mjs` and `scripts/render_pilot_captions.py` so the existing player and export trim logic apply to the same source. Restore original narration by clearing its reference in a revision-checked save.

## 3. Execution steps

1. Exercise valid uploads, invalid uploads, stale writes, and restoration through the local editor server tests.
2. Add take validation, media preparation, and revision-checked save and restore actions.
3. Add the Hook controls and resolve the saved picture and audio combination in preview and both export entry points.
4. Verify playback, trimmed export, and both restoration orders using the pilot and a distinguishable test take.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `editor/main.jsx`, `editor/panels.jsx` | Modify | Hook recording selection and save or restore controls |
| `scripts/editor-project.mjs`, `scripts/preview-editor.mjs` | Modify | Persist the take selection and serve revision-specific media |
| `scripts/editor-audio.mjs` | Proposed new file | Validate the take and prepare combined preview media |
| `scripts/render_pilot_captions.py` | Modify | Resolve and validate audio-aware media for saved CLI export |
| `tests/editor-preview.test.mjs`, `tests/test_saved_project_export.py` | Modify | Exercise save and restore, compatibility, and export resolution |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Invalid or overlong WAV, or FFmpeg failure | Surface an actionable error and retain the last saved media |
| Revision changes during preparation | Reject the stale save and keep the newer revision selected |
| Referenced media is missing | Report the missing artifact before export starts |
| Picture changes while the replacement take is active | Preview and export select the new picture with the saved take |

## 6. Verification scenarios

1. Upload a distinct take shorter than the Hook. Reload the editor, play through the scene boundary, and export from the browser and CLI. Confirm the take and silence within the Hook, the original audio after it, the same next-scene frame, and the same WebVTT cues as before the upload.
2. Trim the Hook and export again. Compare the MP4 against preview at the trim and scene boundaries.
3. Combine a replacement picture with the replacement take. Restore each independently and confirm that the other selection still plays.
4. Try a corrupt WAV, an overlong WAV, and a save from a stale tab. Verify the previous good revision remains playable. Reopen a project created before audio replacement and verify its original narration.

## 7. Execution results

The Hook narration panel saves a take against the open project revision and restores the original narration independently of the picture. The saved audio is composed with the selected picture before publication. Trimmed export now uses one timestamp tick per frame, which prevented a duplicate frame in the 15-frame trim regression.

- The server test covered valid, corrupt, overlong and stale requests, reopening, and both restoration orders. The picture-combination test supplied a fixture at the native renderer boundary.
- The Chrome test saved and reopened the take, trimmed the Hook, and decoded audio from the selected preview, the browser MP4 and the CLI MP4. All three used the take and its silence padding followed by the original narration. The next scene began at edited frame 135 after the 15-frame trim.
- The Python suite passed all seven tests with local FFprobe, including saved-project compatibility and validation.
- The editor build passed, and the editor suite reported 13 passes. Its optional Docker worker browser test was skipped.
