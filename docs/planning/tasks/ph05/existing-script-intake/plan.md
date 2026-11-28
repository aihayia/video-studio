# PH05-T12 — Start a project from an existing script

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat for arbitrary existing narration scripts.

The repository has a manually authored Database Index storyboard and a production skill that guides script breakdown. Add a local CLI workflow for turning an existing narration script into a reviewable, engine-independent storyboard. This gives the next video a starting point beyond the pilot.

## 1. Outcome and acceptance criteria

- Initialize a new draft from a local UTF-8 text script and preserve the original narration byte for byte.
- Review a scene breakdown with narration excerpts, an explanation goal, visual intent, estimated duration, and any relationship to the preceding scene.
- Revise the visual intent of one scene and validate the draft again. Its scene ID and narration stay the same, and the other scenes retain their previous values.
- Reject invalid scene references or an incomplete breakdown with an actionable diagnostic. Refuse to overwrite an existing project during initialization.

## 2. Proposed behavior and integration

Use the [production skill](../../../../../skills/programming-explainer-production/SKILL.md) to draft the scene breakdown with Codex. The [pilot storyboard](../../ph02/storyboard/plan.md) provides a reference for review fields. The local OpenMontage schemas use ordered scene IDs and explicit links to script sections. This workflow links scenes directly to spans in the supplied source text, which lets the CLI verify full coverage before any speech timing exists.

Extend the production workflow with a script intake CLI and a draft manifest. The CLI copies the original source into the draft project and validates the scene proposal. Scene narration is derived from contiguous source spans using zero-based Unicode character offsets with exclusive ends. Require the spans in order to cover the entire original text. The review output shows each excerpt and the proposed scene details.

For this slice, a scene revision edits storyboard fields in the draft manifest and reruns validation. Estimated durations guide review. Measured narration and frame timing enter later production steps.

### Scene proposal format

For a script containing exactly `Hi!\nBye!\n` with LF line breaks, use the following proposal.

```json
{
  "version": 1,
  "scenes": [
    {
      "id": "opening",
      "start": 0,
      "end": 4,
      "goal": "Greet the viewer",
      "visual_intent": "Show the opening title",
      "estimated_seconds": 1
    },
    {
      "id": "closing",
      "start": 4,
      "end": 9,
      "goal": "Close the video",
      "visual_intent": "Fade the title",
      "estimated_seconds": 1.5,
      "follows": "opening"
    }
  ]
}
```

Offsets count Unicode code points, including whitespace and line endings. A CRLF line break takes two positions. Each scene has a unique ID. The optional `follows` field names the immediately preceding scene. Draft initialization creates `narration.txt` and `storyboard.json`, and review emits UTF-8 JSON with each scene's derived `narration` text.

## 3. Execution steps

1. Inspect the existing storyboard workflow and the local OpenMontage reference for a reusable scene representation.
2. Specify the draft format and test script preservation, scene span coverage, and initialization collisions through the CLI.
3. Add draft initialization, validation, and a readable scene review command.
4. Exercise the flow with a supplied-script fixture and revise a single scene's visual intent.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/script_intake.py` | Proposed new file | Initialize, validate, and display a script-based draft |
| `tests/test_script_intake.py` | Proposed new file | Verify the CLI using temporary draft projects |
| `docs/planning/tasks/ph05/README.md` | Modify | Record the verified workflow and commands |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Empty script or invalid UTF-8 | Reject initialization with a source diagnostic |
| Scene spans have a gap, overlap, or out-of-range boundary | Identify the invalid span and preserve the source |
| Destination already exists | Report the collision and preserve the destination |

## 6. Verification scenarios

1. Import a script containing punctuation, non-ASCII characters, and line breaks. Compare the stored source bytes with the input and compare the concatenated review excerpts with its decoded text.
2. Draft a multi-scene proposal, revise the visual intent of one scene, and confirm validation still passes. Compare scene IDs and content before and after.
3. Try an invalid script, an incomplete scene breakdown, and an existing destination. Check the diagnostic and inspect the destination for partial or overwritten files.

## 7. Execution results

The CLI provides `init`, `validate`, and `review` commands. Public CLI tests verify byte-for-byte preservation, Unicode offsets, a scene-only edit, invalid proposal diagnostics, and collision handling. The Python suite passed all 10 tests with local FFprobe.
