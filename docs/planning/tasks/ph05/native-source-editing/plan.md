# PH05-T08 — Edit and render the native Hook scene

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Awaiting confirmation of the Hook-first scope and fixed scene duration.

Manim renders the Database Index pilot as a single 90-second scene today. Make the five-second Hook independently editable so the editor can render and replace its picture without rerendering the other five sections.

## 1. Outcome and acceptance criteria

- Open the Hook's Python source in the local editor and explicitly start a render.
- Save a successful replacement as a new project revision. Reopen it and verify that preview and export use the replacement at the same source frames.
- Keep the original scene duration and the existing narration, subtitles, and trim boundaries. Restore the original Hook from the editor.
- Show render errors and retain the draft while the last successful picture remains available. Reject a stale render result when the project has changed in the meantime.

## 2. Proposed behavior and integration

Extract the existing Hook animation into an independently renderable Manim scene and reuse its animation from the full pilot. Use the existing adapter and production portrait profile. Store edited Python separately in the local project directory and reference the successful source and artifact from the revision-checked project.

Render only on an explicit action. Run the Python worker in the restricted rendering environment required by the project design, with access to staged inputs and output and without project secrets. Verify the available isolation before exposing browser-triggered rendering.

Check that the result has the original Hook frame count, frame rate, and dimensions. Stage the picture replacement against the clean pilot so the same completed media is available to browser preview and saved export. Commit the new media reference only after validation and a revision check.

## 3. Execution steps

1. Isolate the Hook and compare its output with the original Hook at representative frames.
2. Add the local editor source field and a render action backed by the restricted worker.
3. Publish a successful render through the current project revision flow and connect preview and export.
4. Test a visible edit, a failed render, a stale completion, and restoration.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `fixtures/database-index/native.py` | Modify | Expose the Hook as an independent Manim scene |
| `editor/index.html`, `editor/editor.js`, `editor/editor.css` | Modify | Source editing, render action, and status |
| `scripts/editor-project.mjs`, `scripts/preview-editor.mjs` | Modify | Store source and artifact references and serve the selected revision |
| `scripts/editor-export.mjs` | Modify | Use the same selected picture as preview |
| `tests/editor-preview.test.mjs` | Modify | Exercise the render and replacement workflow |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Python error, unavailable worker, or wrong output duration | Show a diagnostic and keep the last successful picture |
| Project is edited while rendering | Reject publication of the stale result |
| Older project has no replacement | Open with the original pilot picture |
| User restores the original Hook | Save a revision that uses the original picture |

## 6. Verification scenarios

- Change a visible color or title in the Hook. Confirm that only the Hook's Manim render runs, compare preview and export at several Hook frames, and check that surrounding frames and narration timing are preserved.
- Submit source that raises an error and source that changes the duration. Confirm that the open draft remains available and the last successful revision is still playable and exportable.
- Complete a render after another tab saves a change. Confirm that the newer revision survives. Restore the original Hook and reopen the project.

## 7. Execution results

Implementation and behavior verification are pending.
