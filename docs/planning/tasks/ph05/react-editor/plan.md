# PH05-T10 — Migrate the local editor to React

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** React migration and local build step approved in chat.

The local server currently serves a static editor whose JavaScript handles playback, caption and trim drafts, and export. Move the interface to React before adding more editing panels. Keep the existing styling, local URLs, and saved-project workflow.

## 1. Outcome and acceptance criteria

- Install and build the editor with npm, then open it using the existing local server command.
- Play and scrub the pilot, navigate scenes, and step through trim boundaries.
- Edit subtitles and trim scenes, save and reopen a revision, and verify stale save handling.
- Preserve export validation messages and MP4 and WebVTT downloads.
- Verify layout at desktop and phone widths using the existing browser checks.

## 2. Proposed behavior and integration

Use React and Vite for the editor. Commit the npm manifest and lockfile and serve the Vite production assets from the existing local server. The editor and its API stay on the same origin. A fresh checkout will require a frontend build before launching the editor.

Give playback, timeline, captions, and export their own components. Keep the current project revision and drafts in React state. Use a video element ref for seek and playback, with its event listeners and frame callback cleaned up when the component unmounts. Retain the current API request shapes, saved project format, and export implementation.

## 3. Execution steps

1. Run the existing browser suite against the plain JavaScript editor as a baseline.
2. Add the frontend build and connect its generated assets to the local server.
3. Port the interface to React, keeping the existing CSS and accessible control labels.
4. Run the same browser suite against the built editor and verify a real trimmed export.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `editor/` | Modify | React entry point and editor components |
| `package.json`, npm lockfile, Vite config | Add | Reproducible local frontend build |
| `scripts/preview-editor.mjs` | Modify | Serve the built editor |
| `tests/editor-preview.test.mjs` | Modify if needed | Build the frontend for browser verification while preserving behavior assertions |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Frontend assets have not been built | Report the build command when opening the editor |
| Pilot media is missing | Keep the timeline readable and disable transport |
| Another tab saves a newer revision | Preserve the local draft and show the existing conflict feedback |

## 6. Verification scenarios

- Build from the npm lockfile and load the editor from the existing loopback server.
- Run the existing Node and Chromium tests covering playback, captions, scene trims, and export preflight. Verify a real MP4 and VTT export and the mobile layout.

## 7. Execution results

- React now renders the preview, timeline, caption editor, trim controls, and export status. The local server serves the Vite build on the existing origin. The npm script selects the editor root directly, so the build uses Vite defaults.
- A clean `npm ci --offline --no-audit --no-fund` installed from the lockfile. All eight editor tests passed against both the original editor and the built React editor, including a real trimmed MP4 and WebVTT export and the mobile layout check.
- The daily branch script refused to switch from `main` because the working tree already had pending changes. The task is uncommitted.
