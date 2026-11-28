# PH05-T20 — Review a draft in the local frontend

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Approved in chat.

The local frontend opens the Database Index pilot. The draft CLI now creates a matching narrated MP4 and WebVTT for other videos. Add a browser review page for a selected draft bundle so users can watch it, seek, and toggle captions locally.

## 1. Outcome and acceptance criteria

- Start the local server with a draft preview bundle and open its review page.
- Play and seek the MP4 with browser controls. Turn its WebVTT captions on and off.
- Show a clear error when the selected bundle lacks either file.
- Keep the existing pilot editor available at its current address path.

## 2. Proposed behavior and integration

Add a `--draft-preview <bundle-directory>` startup option to `scripts/preview-editor.mjs` and serve the review page at `/draft-preview`. Mount a small React view from the existing frontend build. Use the browser's video and caption controls and reuse the server's MP4 byte-range support.

Read the directory from the server command line. Expose only the two fixed bundle files, `storyboard-preview-narrated.mp4` and `captions.vtt`, through dedicated routes. Bind to loopback as today. This page supports playback review for an already assembled draft.

## 3. Execution steps

1. Add server and browser tests for the selected bundle, missing files, video seeking, caption visibility, and continued access to the pilot.
2. Add startup validation, media routes, and the React review page.
3. Verify the page with a real captioned preview bundle.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/preview-editor.mjs` | Modify | Accept the bundle at startup and serve the review routes |
| `editor/main.jsx`, `editor/editor.css` | Modify | Show the browser review page |
| `tests/editor-preview.test.mjs` | Modify | Verify the server and browser workflow |
| `docs/planning/tasks/ph05/README.md` | Modify | Document how to open a draft preview |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Bundle path is missing or lacks a required file | Identify the missing path at startup |
| Server starts without a selected bundle | The pilot loads and the draft routes return 404 |
| Browser requests a video byte range | Return the requested bytes for seeking |
| Request tries a different file or path | Return 404 |

## 6. Verification scenarios

1. Start the server with a bundle. Open the review page, play the video, and seek to a captioned scene.
2. Toggle captions and confirm the expected cue at the selected time.
3. Test missing and unconfigured bundles. Verify access to the existing pilot editor and run its browser regressions.

## 7. Execution results

The local editor now serves the selected bundle at `/draft-preview`. The server checks for both bundle files at startup and serves the MP4 through its existing byte-range handler.

The editor suite covers the draft page, file allowlist, byte ranges, missing files, unconfigured routes, and Chrome playback and caption selection. A separate smoke test assembled a narrated MP4 and WebVTT with the Python CLI and verified playback, seeking, and an active cue through the CLI-started server.
