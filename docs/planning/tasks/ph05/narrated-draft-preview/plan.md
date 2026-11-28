# PH05-T18 — Add narration to a storyboard preview

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat.

The draft preview joins rendered pictures using their actual frame counts. Add support for a recorded narration take per scene so the user can check the spoken explanation against those pictures and cuts.

## 1. Outcome and acceptance criteria

- Assemble a narrated preview from rendered scene MP4s and one local PCM WAV per storyboard scene.
- Start each take at the first output frame of its scene. Pad shorter takes with silence up to the next cut and preserve all picture frames.
- Name any missing, unreadable, or overlong take in the error. Preserve the previous narrated preview if assembly fails.
- Report the narrated preview path and scene cut frames using the existing JSON output.

## 2. Proposed behavior and integration

Extend `python -m scripts.assemble_draft_preview <draft>` with `--narration-dir`. When given, load `<narration-dir>/scene-<id>.wav` for every scene. Validate each take against that scene's actual render length. Convert the takes to a common 48 kHz mono stream and use the rendered frame counts to calculate exact audio sample boundaries.

Reuse the existing picture filter, profile checks, staging directory, and atomic publication. Save the result as `storyboard-preview-narrated.mp4`. This step uses recordings supplied by the user and applies no time stretch. It gives the user a direct way to hear where a recording needs to be shortened or a scene needs a longer render.

## 3. Execution steps

1. Add an end-to-end test with distinct tones and scene lengths to verify take placement and silence at the cut.
2. Extend assembly to validate takes, join the audio segments, and verify the resulting picture and audio durations before publication.
3. Check missing and overlong takes, and confirm the existing picture-only assembly still works.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/assemble_draft_preview.py` | Modify | Accept and align per-scene WAV files |
| `tests/test_assemble_draft_preview.py` | Modify | Verify sample placement, cuts, diagnostics, and artifact preservation |
| `docs/planning/tasks/ph05/README.md` | Modify | Document the verified narrated-preview workflow |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Take is shorter than the rendered scene | Fill the remaining interval with silence |
| Take exactly fits | Keep the full take within the scene |
| Take exceeds the rendered scene duration | Name the scene and report the maximum duration |
| Take is missing or invalid | Report the expected file and preserve the previous preview |

## 6. Verification scenarios

1. Assemble a two-scene preview with different tones. Decode samples before and after the cut to check the first take, silence, and the second take. Verify the picture frame count and cut report.
2. Assemble with an exactly fitting take. Confirm the output stream duration matches the picture.
3. Retry with missing, invalid, and overlong inputs. Confirm the previous narrated preview remains unchanged. Run the original picture-only regression tests.

## 7. Execution results

The assembly CLI produces a separate narrated MP4 using mono 48 kHz audio. Tests decoded two distinct tones, verified silence before the cut, and confirmed a one-second take fit exactly. They also checked the picture frame count, a fractional-second scene, and preservation of the previous preview after missing, invalid, or overlong inputs. The picture-only regression checks passed.
