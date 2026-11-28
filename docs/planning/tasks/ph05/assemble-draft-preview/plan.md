# PH05-T17 — Assemble a storyboard preview

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat.

Selective rendering produces one MP4 per storyboard scene. Add a CLI command that assembles those renders into a single picture preview so the user can review cuts and pacing across the draft.

## 1. Outcome and acceptance criteria

- Assemble the selected portrait profile's scene MP4s in saved storyboard order.
- Keep every rendered frame. Derive the output duration and scene cut frames from the actual renders.
- Report the output path and the first output frame of each scene. Produce a picture-only MP4 for this review step.
- Identify the scene when a render is missing, unreadable, or incompatible. Preserve the previous preview if assembly fails.

## 2. Proposed behavior and integration

Add `python -m scripts.assemble_draft_preview <draft>`, with the same portrait profile options as selective rendering. Reuse the saved-storyboard validator and the path convention from [selective rendering](../selective-scene-render/plan.md). Verify each scene against the selected profile with FFprobe before encoding.

Use FFmpeg to join the picture streams in storyboard order. Reset each segment's timestamps and use one timestamp tick per output frame. Write to a staging file and check that its decoded frame count equals the sum of the source counts before replacing `renders/<profile>/storyboard-preview.mp4`. Actual frame counts govern cuts. Narration, captions, and editor playback belong to subsequent integration work.

## 3. Execution steps

1. Add an end-to-end CLI test with visibly distinct scene renders of different lengths and a storyboard order that differs from filename order.
2. Implement media validation, sequential assembly, and publication after output verification.
3. Probe and sample the first and last frames around each cut. Check that a rejected input preserves the previous preview.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/assemble_draft_preview.py` | Proposed new file | Validate and assemble the scene pictures |
| `scripts/render_draft_scene.py` | Modify if needed | Share portrait profile selection and scene artifact paths |
| `tests/test_assemble_draft_preview.py` | Proposed new file | Verify scene order, frame boundaries, and failure behavior |
| `docs/planning/tasks/ph05/README.md` | Modify | Document the verified preview command |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Missing scene render or mismatched profile | Name the scene and required path or profile |
| Only one scene | Create a preview with the same frame count and duration |
| FFmpeg fails or output frame count differs | Keep the previous preview available |

## 6. Verification scenarios

1. Assemble multiple scenes and check frame order at the cuts with decoded frames. Compare the output duration, total frame count, and reported cut frames with the inputs.
2. Assemble a one-scene draft and verify its full duration.
3. Remove or replace an input with incompatible media in a test draft and verify the previous preview is unchanged.

## 7. Execution results

The CLI validates the scene media and publishes a picture-only MP4 after verifying its decoded frame count. It also rejects a scene artifact replaced during assembly.

The two-scene test decoded three red frames followed by six blue frames, with the cut reported at frame 3 and the duration reported as 0.6 seconds. A one-scene draft preserved all five frames. Missing and incompatible inputs preserved the previous preview bytes.
