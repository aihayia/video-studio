# PH05-T01 — Open and scrub a pilot in the local frontend

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** The user replied “ok” to the read-only preview proposal.

The Database Index pilot currently opens as a local MP4, while its scene and caption timings live in separate files. This task puts playback and navigation together in a browser workspace.

## 1. Goal and acceptance

- Start a local server with one command and open a browser workspace showing the existing Database Index pilot.
- Play, pause, drag the playhead, seek by clicking a scene, and step one frame at a time while paused.
- Show the current time, active scene, and active caption at the same position on the timeline. Provide keyboard access to playback and stepping.
- Show a clear missing-media state when the local pilot export is unavailable.

## 2. Approach and integration points

Use the browser's video element for the reviewed 1080p MP4. A small Node server bound to loopback will serve the UI, pilot media, and caption timing with byte-range support for video seeks. Use the approved storyboard windows and WebVTT as the pilot timing sources. Keep the preview read-only so this task can ship before the revision-checked `editor_project.json` interface needed by editing.

The HyperFrames playhead hook confirms useful interaction concepts such as a shared playback time and explicit seeks. It is coupled to React state, zoom and timeline editing. The preview can implement its small control surface directly with standard DOM and media APIs.

## 3. Execution steps

1. Serve the frontend and allowlisted pilot resources locally.
2. Implement the preview monitor, transport controls, scene timeline and caption panel.
3. Verify playback, boundary seeks and keyboard controls in Chromium. Inspect desktop and narrow layouts.

## 4. Proposed files

- `editor/` for the local frontend assets.
- A local server entry point under `scripts/`.
- A focused browser verification under `tests/`.

## 5. Exceptions

Use frame indices from `0` through `frameCount - 1` for paused stepping. Treat scene and caption windows as start-inclusive and end-exclusive. Missing media should leave the page readable with clear disabled playback controls. Keep the server bound to loopback and restrict media routes to the pilot files.

## 6. Verification

Open the pilot and verify its 90-second duration at 30 fps. Seek to each scene start and check the selected scene and caption behavior. Step forward and back around a boundary and check the frame index. Exercise playback, keyboard focus, HTTP byte ranges, a missing-media state, and a narrow viewport.

Launch from the repository root and open `http://127.0.0.1:4173`.

```powershell
node scripts/preview-editor.mjs
```

For the browser tests, use the same local Playwright Core installation as the fixture renderer.

```powershell
$env:VIDEO_STUDIO_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node --test tests/editor-preview.test.mjs
```

## 7. Execution results

- Implemented the preview monitor, six scene jumps, the frame slider, keyboard transport, and an inspector for the 30 caption cues. The preview uses the existing 1080 × 1920 synthetic review MP4 and local WebVTT timing. The Node server binds to loopback.
- All three Node tests passed with Chromium, including seeking to all six scene starts, stepping across a boundary, rapid play/pause, caption seeks, media byte ranges, and a missing export. The viewport tests verified that the portrait video fits at 1360 px and 390 px. All four Python tests also passed.
- Started the CLI server and inspected browser screenshots at desktop and narrow sizes. The scene timeline remains visible alongside the preview controls without cropping the video.
- The daily branch script refused to switch with existing changes, so this task is uncommitted.
