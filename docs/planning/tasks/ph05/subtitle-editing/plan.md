# PH05-T02 — Edit and save pilot subtitles

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** The user replied “ok” to the subtitle editing and save proposal.

The local viewer plays the Database Index review MP4, whose captions are drawn into its picture. This task makes subtitles editable by pairing the original picture and synthetic narration with a browser caption layer. Subtitle changes will survive a reload.

## 1. Goal and acceptance

- Select an existing cue, edit its text or start and end time, and see the change on the paused frame or during playback.
- Save the cue changes, reload the editor, and see the saved revision and edited cues.
- Reject blank text, inverted or overlapping intervals, and cues outside the video bounds. Accept adjacent cues using start-inclusive and end-exclusive intervals.
- Open the same revision in two tabs. After one tab saves, the other tab must get a conflict and retain its draft instead of silently overwriting the newer revision.

## 2. Approach and integration points

Use a single local `editor_project.json` for the pilot, stored under `.local-render/editor/database-index/`. Seed it from the same scene windows and WebVTT that the current viewer uses. The initial file stores a schema version, project ID, render profile, scene ranges in frames, and subtitle cues with stable IDs, integer millisecond ranges and plain text. Use milliseconds to retain the precision of the imported WebVTT.

Add read and subtitle-update operations to the existing loopback server. Return a revision token derived from the persisted file contents. When saving, compare the expected revision before replacing the file, serialize saves through the local server, and use a temporary sibling file and atomic rename. Browser and future AI callers must use that same save operation to participate in conflict detection.

Keep the existing monitor, scene controls, and timeline clock. Draw subtitle text in a browser overlay over the clean preview MP4. The local preview clip contains the native picture and the existing synthetic narration. The subtitle save does not need a Manim render. Exporting a saved revision to a new MP4 is a later task.

## 3. Execution steps

1. Seed and validate the local project and add revision-aware read and save operations.
2. Add cue-edit controls, live overlay, and save and conflict feedback to the preview.
3. Verify valid edits, invalid intervals, playback at cue boundaries, persistence, and two-tab conflicts in Chromium.

## 4. Proposed files

- `scripts/preview-editor.mjs` and a small project persistence module for the local file contract.
- Existing `editor/` HTML, CSS and JavaScript for the cue fields and overlay.
- `tests/editor-preview.test.mjs` for browser integration and a focused project persistence test.
- Generated local project and clean MP4 under `.local-render/`.

## 5. Exceptions

If the local inputs are missing, report the missing file and leave transport disabled. An invalid save leaves the persisted revision intact. A conflict keeps the draft in the current tab and allows the newer revision to be loaded deliberately.

## 6. Verification

Test at least one changed text cue and one changed timing cue at a frame boundary, an unchanged round trip, a stale write, invalid timing, and save/reopen. Confirm the server uses the clean picture with one live caption layer.

```powershell
$env:VIDEO_STUDIO_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node --test tests/editor-preview.test.mjs
```

If the clean preview needs to be recreated, use the existing native and synthetic review exports:

```powershell
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
$media = '.local-render/database-index'
& $ffmpeg -n -i "$media/database-index-animatic-1080p-review.mp4" -i "$media/database-index-synthetic-1080p-review.mp4" -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart "$media/database-index-clean-preview.mp4"
```

## 7. Execution results

- Prepared `.local-render/database-index/database-index-clean-preview.mp4` by stream-copying video from the native animatic and AAC audio from the synthetic review cut. Stream hashes matched both sources. FFprobe confirmed 1080 × 1920 at 30 fps with both streams spanning 0–90 seconds.
- The loopback server seeds `.local-render/editor/database-index/editor_project.json` on first open and exposes revision-checked subtitle updates. Existing projects are loaded from disk. Saves are serialized in one server process and use atomic replacement. Writes through that process are the supported concurrency boundary.
- The UI edits text and millisecond timing in the caption inspector and updates one live caption overlay. All five Node tests passed, including a frame-boundary edit, save/reopen, invalid input and a two-tab conflict with the stale draft preserved. All four Python tests passed.
- Confirmed the current server is running on `127.0.0.1:4173` and inspected the subtitle editor in Chromium. Saved-revision export is pending. Existing working-tree changes blocked the daily branch switch, so task files are uncommitted.
