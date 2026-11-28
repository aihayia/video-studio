# PH05-T19 — Add captions to a narrated preview

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat.

The draft assembly CLI can join scene pictures and narration. Add optional caption cues so a reviewer can follow the wording and check timing across scene cuts.

## 1. Outcome and acceptance criteria

- Supply a UTF-8 JSON file containing timed caption cues keyed by storyboard scene ID. Cue times are relative to the start of each scene.
- Convert the cues to one WebVTT file using the same render-derived cut frames as the narrated preview.
- Publish the matching MP4 and WebVTT together. Report both paths and the scene cut frames.
- Reject unknown scene IDs, invalid cue text or times, and cues that extend beyond a scene. Keep prior preview bundles available.

## 2. Proposed behavior and integration

Extend `scripts.assemble_draft_preview` with `--captions <file>` alongside `--narration-dir`. Each scene entry is a list of cues with `start_ms`, `end_ms`, and `text` fields. Require nonoverlapping cues in order within each scene. Scenes may have no captions. Cues are supplied by the user or prepared from the reviewed recording.

Add each cue's relative times to its exact scene start derived from frame count and frame rate. Convert the resulting boundaries to WebVTT milliseconds and verify cue order at adjacent scene cuts. Use the existing pilot WebVTT escaping and formatting behavior through a shared helper. Stage both files and publish them in one new bundle directory under the selected portrait profile. Existing assembly invocations keep their current output paths.

## 3. Execution steps

1. Add tests for captions around a fractional-frame-time cut, missing captions in one scene, invalid cues, and literal text escaping.
2. Add cue validation and timeline conversion. Wrap existing narrated assembly and the WebVTT result in one preview bundle.
3. Inspect the resulting video and caption timestamps and rerun the picture-only and narrated-preview regression tests.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/assemble_draft_preview.py` | Modify | Validate captions and publish a narrated preview bundle |
| `scripts/render_pilot_captions.py`, shared WebVTT helper | Modify, proposed new file | Share WebVTT formatting with the existing pilot exporter |
| `tests/test_assemble_draft_preview.py` | Modify | Exercise the caption timeline and publication behavior |
| `docs/planning/tasks/ph05/README.md` | Modify | Document cue input and preview outputs |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Cue overlaps its neighbor or exceeds the scene duration | Name the scene and cue before publishing anything |
| Scene has no supplied cues | Preserve its picture and narration with no displayed captions during that scene |
| Cue contains literal markup characters | Escape them in the WebVTT |
| Media or caption processing fails | Preserve previous bundles |

## 6. Verification scenarios

1. Assemble two rendered scenes with captions just before and after the cut. Verify the absolute WebVTT times against the reported cut and the decoded picture and audio.
2. Include literal markup characters and leave one scene uncaptioned. Verify the expected cue text and placement.
3. Retry with malformed JSON, unknown scene IDs, and invalid timing. Confirm the previous MP4 and WebVTT stay available.

## 7. Execution results

The CLI publishes a new preview directory containing the narrated MP4 and matching WebVTT. It shares caption escaping and timestamp formatting with the pilot exporter.

The CLI regression test verified the millisecond timestamp across a five-frame cut at 15 fps, literal text escaping, and omission of cues for an uncaptioned scene. Malformed JSON, unknown scenes, invalid cue text, overlaps, and cues that ran past a cut preserved the previous bundle.
