# PH05-T06 — Change scene playback speed

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Awaiting confirmation of scene speed options and narration behavior.

The local editor trims the Database Index pilot by selecting source frames. Add a speed control to the scene inspector so users can change how long the retained footage takes to play. Picture, narration, and captions follow the same edited timeline.

## 1. Outcome and acceptance criteria

- Choose 0.5×, 0.75×, 1×, 1.25×, 1.5×, or 2× for an individual scene and save the revision.
- Reopen the project and see the saved speed and revised scene duration. Later scenes move to the end of the retimed scene.
- Scrub, step, and play across the retimed scene. Export the saved revision and verify its frame count, sampled frames, narration timing, and WebVTT cues.
- Preserve narration pitch in browser playback and export. Load older projects at 1× and reject unsupported rates or stale saves.

## 2. Proposed behavior and integration

Extend the scene settings and reuse the existing revision-checked trim save. Store an optional playback rate per scene. Keep the trim bounds and subtitle times in source coordinates so a speed change can be reversed by selecting 1×.

Compute edited duration as the number of retained source frames divided by the rate, rounded up to an output frame. At output frame offset `k`, sample source frame `inFrame + floor(k × rate)`. Use the same rule in preview and export. Clip captions to the retained source range, then divide their offsets from the scene start by the rate and place them on the edited timeline.

Use pitch-preserving browser playback and FFmpeg audio tempo adjustment. Align each audio segment to its edited frame duration, padding silence if required. Export stays at the existing project frame rate.

## 3. Execution steps

1. Add failing checks for a shortened scene, a slowed trimmed scene, and old project compatibility.
2. Add saved scene speed and include it in the timeline mapping used by editor playback and scrubbing.
3. Retime picture, narration, and VTT during export.
4. Test both sides of mixed-speed scene joins using the local browser and FFmpeg.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `editor/index.html`, `editor/editor.js` | Modify | Scene speed control and preview mapping |
| `scripts/editor-project.mjs`, `scripts/preview-editor.mjs` | Modify | Validation, revision save, and edited scene positions |
| `scripts/render_pilot_captions.py` | Modify | Frame sampling and audio and subtitle retiming |
| `tests/editor-preview.test.mjs`, `tests/test_saved_project_export.py` | Modify | Mixed-speed preview, persistence, and export regression tests |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Missing rate in an older project | Use 1× |
| Unsupported rate or stale revision | Reject the write and preserve the saved project |
| Trimmed scene shorter than one output frame at the selected rate | Produce one output frame |
| Caption crosses a scene boundary | Map each retained portion using that scene's rate |

## 6. Verification scenarios

- Set a 150-frame scene to 2× and verify that it occupies 75 edited frames. Step through the next scene boundary and compare frames with the exported MP4.
- Slow a 31-frame retained range to 0.75× and verify a duration of 42 edited frames, sampled source frames, aligned narration, and retimed captions.
- Reopen a mixed-speed project, restore 1×, and verify that an older subtitle-only project retains its original duration.

## 7. Execution results

Implementation and behavior verification are pending.
