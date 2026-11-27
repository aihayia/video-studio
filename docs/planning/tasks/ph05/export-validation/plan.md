# PH05-T09 — Validate the saved project before export

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Pre-export behavior approved in chat.

The editor checks for a saved revision and a clean pilot file before export. The exporter also checks project data, but several failures appear in the browser as a generic export error. Run the input checks before caption capture or encoding and tell the user which input needs attention.

## 1. Outcome and acceptance criteria

- **Export MP4** checks the exact saved revision and starts rendering automatically when it passes.
- An invalid scene or trim range identifies the scene. An invalid subtitle identifies the cue.
- A missing, empty, unreadable, or incompatible clean pilot video identifies the asset and the failed check.
- Valid older projects still export. A rejected preflight creates no export bundle.

## 2. Proposed behavior and integration

Keep the existing export action and saved-project format. Reuse the project store's scene checks and the Python exporter's saved-project parser. Add an FFprobe check for the source video's picture, narration stream, and timing against the pilot profile. Run it before launching Chromium for caption capture. Keep the existing FFprobe check on the output because it checks the encoded result.

Return actionable errors through the existing export status area. The CLI should report the same project and media failures. Geometry-dependent caption fitting remains part of caption capture.

## 3. Execution steps

1. Add regression cases for an invalid scene, an overlapping cue, and incompatible clean media.
2. Return scene and cue context from existing validators, then probe the source before caption capture.
3. Connect actionable diagnostics to browser export and verify a successful export after a corrected input.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/editor-project.mjs`, `scripts/preview-editor.mjs` | Modify | Report saved-project and media errors at the export entry point |
| `scripts/editor-export.mjs`, `scripts/render_pilot_captions.py` | Modify | Probe the source and surface actionable diagnostics |
| `tests/editor-preview.test.mjs`, `tests/test_saved_project_export.py` | Modify | Verify rejected inputs and recovery |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| The saved revision changed | Ask the user to reload before exporting |
| The source video exists but has no narration stream | Identify the missing stream and stop before caption capture |
| Validation passes but encoding fails | Preserve the saved project and use the existing render error flow |

## 6. Verification scenarios

- Try to export with invalid saved trim bounds, overlapping subtitle cues, a missing source file, and a source with the wrong duration or a missing audio stream. Confirm each failure identifies the affected input. Confirm no render bundle appears.
- Restore valid inputs and export the saved revision. Confirm that MP4 and WebVTT are available.

## 7. Execution results

- The existing export action checks saved scene and subtitle data, then probes the clean picture and narration streams before caption capture. Input errors identify the affected scene, cue, or source file.
- Eight Node tests passed with Chrome, including rejected trim bounds, overlapping cues, absent, empty, and unreadable media, missing narration, incorrect media duration, and a successful trimmed MP4 and WebVTT export. Rejected requests produced no bundle.
- Six Python tests passed with workspace FFprobe, including compatibility with older saved projects.
- The daily branch script refused to switch from `main` because the working tree already had pending changes. The task is uncommitted.
