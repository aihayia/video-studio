# PH05-T04 — Export a saved revision from the browser

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Authorization** The user asked to continue after the browser export button was identified as the next task.

The editor saves subtitle revisions, and the existing CLI exports those snapshots. Add a browser entry point that submits the current saved revision and reports the resulting downloads.

## 1. Goal and acceptance

- Start an export from **Export MP4** and show progress followed by MP4 and WebVTT download links.
- Disable export for unsaved subtitle edits. Reject a stale revision or a second concurrent render request.
- Use the verified CLI to export the exact accepted snapshot without changing project data.

## 2. Approach and integration points

The loopback server accepts a revision token and passes a temporary copy of that exact saved snapshot to the existing caption exporter. The server permits one active export to limit local CPU use. The browser receives routes to download the generated MP4 and VTT. Download routes match generated bundle IDs and those two fixed filenames.

## 3. Execution steps

1. Connect the loopback request to the caption compositor and expose the two downloads.
2. Connect the export button and display saved revision, progress, and errors.
3. Save a real subtitle edit in a test project, export it through Chromium, and verify both downloads.

## 4. Files

The browser controls live under `editor/`. The local runner is `scripts/editor-export.mjs`. It reuses `scripts/render_pilot_captions.py`, and `tests/editor-preview.test.mjs` exercises the complete workflow.

## 5. Exceptions

Report missing tools, stale revisions, busy exports, and caption layout failures locally. Browser export uses the same locally installed Chromium, Python, FFmpeg, and FFprobe as the CLI.

## 6. Verification

Click **Export MP4** from a saved revision. Check the edited subtitle in the downloaded VTT and the video bytes in the MP4. Check that a stale revision or duplicate request is rejected and that unrelated files cannot be downloaded.

```powershell
node scripts/preview-editor.mjs
```

Open `http://127.0.0.1:4173`. The server uses the workspace-local Python and FFmpeg tools and the installed Chrome. Override their paths with `VIDEO_STUDIO_PYTHON`, `VIDEO_STUDIO_FFMPEG`, `VIDEO_STUDIO_FFPROBE`, or `VIDEO_STUDIO_CHROME` when needed.

## 7. Execution results

- Saved a caption edit in a temporary project, exported it through Chromium, and verified the served MP4 and WebVTT. The caption download includes the edit, and the bundle URL identifies the saved revision.
- The browser disables export while edits are unsaved. The server rejected a stale revision and a second request while the first render was active. It served byte ranges for the MP4 and denied access to the internal export record.
- All six Node tests and five Python tests passed. The end-to-end browser export test took approximately 26 seconds on this machine. The current editor server is running at `127.0.0.1:4173`.
- Existing working-tree changes blocked the daily branch switch, so the task is uncommitted.
