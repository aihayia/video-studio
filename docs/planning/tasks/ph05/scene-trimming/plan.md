# PH05-T05 — Trim scenes in the local editor

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Trim and caption behavior approved in chat.

The pilot editor plays a pre-rendered video and saves subtitle edits. Add frame-based scene in and out controls so a user can shorten the pilot, reopen the saved edit, and export the cut seen in preview.

## 1. Outcome and acceptance criteria

- Set the first retained frame and the first excluded frame within an original scene. Preview, scrubbing, and frame stepping follow the shortened sequence.
- Later scenes close the gap. Picture, narration, and subtitles follow the retained source ranges.
- Save and reopen the same trim. Reject out-of-bounds or empty ranges and stale saves.
- Export the saved revision from the browser. The MP4 frame count and cut boundaries match preview, and WebVTT cues match the edited timeline.
- Open an existing subtitle-only project with its original scene lengths and subtitle edits intact.

## 2. Proposed behavior and integration

Keep each scene's original frame boundaries and save optional retained ranges within them. Missing ranges mean the whole scene is retained. Compute each scene's edited start by adding the lengths of preceding retained ranges. Map each edited frame to the corresponding retained source frame.

Keep stored subtitle times on the original media timeline. Intersect each cue with the retained ranges and shift each surviving part to its edited time. Cues entirely in removed footage disappear from preview and export. This keeps their source timing available if the user extends a trim again.

Extend the editor's existing revision-checked save flow. Use the same frame mapping rules for browser preview and Python export. The clean pilot already contains picture and narration, so export cuts both streams at the retained source boundaries before compositing the remapped captions.

## 3. Execution steps

1. Add a failing regression scenario for a saved trim and its expected frames and cue times.
2. Add trim validation, saved ranges, and the edited timeline mapping.
3. Add in and out controls and connect playback, scrubbing, and subtitle editing to the mapping.
4. Apply the cut to export and verify the browser workflow with the real pilot toolchain.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `editor/index.html`, `editor/editor.js`, `editor/editor.css` | Modify | Trim controls and edited timeline playback |
| `scripts/editor-project.mjs`, `scripts/preview-editor.mjs` | Modify | Validate and persist trim ranges and deliver editor state |
| `scripts/render_pilot_captions.py` | Modify | Cut the clean picture and narration and composite remapped cues |
| `tests/editor-preview.test.mjs`, `tests/test_saved_project_export.py` | Modify | Cover save, reopen, playback mapping, and export boundaries |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Trim reaches an original scene boundary | Accept valid ranges, including a single retained frame |
| Trim is empty or outside the scene | Reject the save and preserve the current revision |
| Caption overlaps a removed section | Display and export only its surviving portions |
| Save or export references a stale revision | Reject the request using the existing revision check |

## 6. Verification scenarios

- Trim frames from both ends of a middle scene and save. Reopen and step across both affected joins. Compare the first and last retained frames with the corresponding original frames.
- Export that revision through Chromium. Check total frames with FFprobe, inspect the picture and narration around the joins, and compare WebVTT cue times with preview.
- Exercise a caption that crosses a cut, a fully removed caption, an invalid range, a stale revision, and an older subtitle-only project.

## 7. Execution results

- The editor applies trims on save. Subtitle edit fields use original video timestamps so restoring a scene can recover previously removed cues.
- All seven Node tests passed with the installed Chrome. The browser reopened a 2,639-frame cut, sought to the four source frames bordering the two joins, played across a join, and exported that same revision. The export check compared the four boundary images with the original video, confirmed retimed WebVTT cues, and correlated a sample of exported narration with the corresponding source audio. The exporter also verified both stream durations.
- All six Python tests passed with the workspace virtual environment and FFprobe. Coverage includes clipping and dropping captions, preserving untrimmed projects, and Manim rendering.
- Browser playback seeks across removed sections of the original video. Continuous audio at those preview joins was not measured.
- The local commit remains pending. The daily branch script refused to switch from `main` because the working tree already contained pending changes.
