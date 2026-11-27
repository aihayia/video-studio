# PH05-T07 — Animate picture position and scale

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat for source-frame timing, linear interpolation, and trim behavior.

The editor previews and exports a trimmed Database Index pilot with captions overlaid on the picture. Add two framing keyframes per scene so users can create a pan or zoom using the existing render.

## 1. Outcome and acceptance criteria

- Select two different frames in a scene and set horizontal offset, vertical offset, and scale at each one.
- Scrub to preview the framing, save it, and reopen the same settings. Reset the scene to its original framing.
- Export the saved revision with the same framing at both keyframes and intervening frames. Captions stay fixed in the portrait frame, and narration follows the saved cut.
- Open older projects with original framing and reject invalid keyframes or stale writes.

## 2. Proposed behavior and integration

Save an optional pair of keyframes per scene through the existing revision-checked project store. Assign each keyframe an integer source frame within the original scene. Store offset in project pixels, with positive values moving the picture right and down. Scale about the center of the picture, then apply the offset. Clip the picture to the portrait canvas and fill uncovered space with black.

Interpolate offset and scale linearly between the two source frames and hold the nearest keyframe outside that interval. Keeping keyframes at source frames preserves the framing of retained footage when the user trims a scene. Restoring the trim makes the hidden part of the animation visible again.

Apply the transform to the video element under the caption overlay in preview. In export, use the same frame mapping and transform the rendered picture before adding captions. Reuse the existing media, subtitle renderer, and export flow.

## 3. Execution steps

1. Add a regression case for saved framing and sampled positions before, between, and after the keyframes.
2. Add scene controls and connect draft framing to the preview, then persist both keyframes together.
3. Apply framing in the exporter and compare frames from the browser and MP4.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `editor/main.jsx`, `editor/panels.jsx`, `editor/editor.css` | Modify | React keyframe controls and preview framing |
| `editor/framing.mjs` | New | Share keyframe validation with the project store and evaluate framing in preview |
| `scripts/editor-project.mjs`, `scripts/preview-editor.mjs` | Modify | Revision-checked save and validation |
| `scripts/render_pilot_captions.py` | Modify | Apply picture transforms before captions |
| `tests/editor-preview.test.mjs` | Modify | Persistence, interpolation, and export coverage |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Keyframes are missing or reset | Show original framing |
| Frames match, lie outside the scene, or scale is nonpositive | Reject the save |
| A trim hides a keyframe | Keep the source-frame position and evaluate the same animation on retained frames |
| An edit would overwrite a newer revision | Reject the save and keep the draft visible |

## 6. Verification scenarios

- Set scale to 1× at the first keyframe and 2× at the second. Verify 1.5× halfway through and check translation the same way.
- Save and reopen a scene with both pan and zoom. Compare browser and exported framing at both endpoints and the midpoint, using a small tolerance for rasterization differences.
- Trim past the first keyframe, export, and verify retained framing, caption placement, and audio timing. Restore the trim and confirm that the original framing sequence returns.

## 7. Execution results

- Added the picture framing form to the React scene inspector. The monitor applies draft or saved framing beneath the caption overlay. Saving or resetting uses the revision-checked project store.
- The exporter applies framing to retained picture frames before compositing captions. The existing trim ranges still determine narration and WebVTT timing.
- The editor tests verify save, reopen, reset, validation, stale-write rejection, and preservation of keyframes hidden by a trim. Chromium and decoded MP4 samples verify framing before, at, between, and after the keyframes.
