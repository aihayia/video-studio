# PH05-T03 — Export a saved subtitle revision

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Authorization** The user replied “ok next” after saved subtitle export was identified as the next task.

Subtitle edits can be saved and reopened in the editor. This task exports a saved revision with its caption text and timing drawn onto the pilot picture.

## 1. Goal and acceptance

- Read one saved `editor_project.json` snapshot and report its revision.
- Export a new 1080 × 1920 MP4 and WebVTT with the saved text and timing and the clean pilot's audio.
- Keep the project file and existing review MP4s intact.
- Reject a mismatched requested revision, invalid cue timing, or captions that do not fit the export layout.

## 2. Approach and integration points

Add a saved-project mode to the existing Chromium caption and FFmpeg compositor. Read the project once, hash the exact snapshot as the editor does, and reuse the same cue timing and clean-shared-media inputs. Write the MP4, WebVTT, and revision record together in a new local export folder. This task adds the CLI entry point for this workflow.

## 3. Execution steps

1. Load and validate the saved snapshot.
2. Render the caption track, mux it with the clean video, and verify the output before publishing the bundle locally.
3. Export a separate saved edit and inspect decoded frames around a caption boundary.

## 4. Files

Extend `scripts/render_pilot_captions.py`. Export bundles are generated under `.local-render/database-index/exports/`.

## 5. Exceptions

The pilot preview uses a fixed video source and profile. Export validates the snapshot against that profile, and Chromium checks that cues fit the caption safe area. A failed export leaves prior bundles and the current project intact.

## 6. Verification

Compare the saved project hash with the revision record, check the WebVTT against the edited text and millisecond times, and decode the MP4 at the corresponding frame boundary. Verify its stream lengths and that the encoded audio packets match the clean preview.

From the repository root, export the current saved pilot with:

```powershell
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
$ffprobe = (Get-ChildItem .local-render/ffmpeg -Filter ffprobe.exe -Recurse).FullName
& ./.local-render/venv/Scripts/python.exe -B -m scripts.render_pilot_captions --chrome 'C:/Program Files/Google/Chrome/Application/chrome.exe' --ffmpeg $ffmpeg --ffprobe $ffprobe --saved-project
```

Supply a path after `--saved-project` to export another saved snapshot. Add `--expect-revision` with the full saved hash to require that exact revision.

## 7. Execution results

- Exported the actual saved revision `722b4a06e188…` to `.local-render/database-index/exports/722b4a06e188-a7a2384a/`. All 2,700 frames decoded, the MP4 has two 90-second streams, and the AAC packet hash matches the clean preview.
- Exported a separate snapshot with an edited cue. The WebVTT shows the new text and its 0.200–4.000 second window. Decoded frames confirmed the caption appears on frame 6 and clears on frame 120. Both bundles record the hashes of their exact saved snapshots.
- All five Python and five Node tests passed. The working project was used read-only. Existing working-tree changes blocked the daily branch switch, so this task is uncommitted.
