# PH05-T13 — Start a draft from an article

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat.

Script intake creates a local draft from a narration script and a proposed scene breakdown. Add an article workflow so a user can supply source text, review a narration adapted from it, and keep the original article with the resulting draft.

## 1. Outcome and acceptance criteria

- Start with a local UTF-8 article or body-text file. Use Codex and the production skill to draft narration and a scene proposal for review.
- Initialize the draft with a byte-for-byte copy of the article and a separate byte-for-byte copy of the reviewed narration.
- Review and revise scenes through the existing CLI. Scene excerpts come from the reviewed narration.
- Reject empty or invalid UTF-8 source text without creating a partial project. Existing script-only drafts continue to validate and review.

## 2. Proposed behavior and integration

Extend `python -m scripts.script_intake init` with an optional `--article` file argument. Reuse the existing destination collision handling, scene proposal format, and contiguous narration spans. With the option present, validate the article before creating the destination and write it as `source-article.txt` alongside the existing draft files. Keep scene validation tied to the supplied narration.

The production skill guides Codex in checking technical claims and adapting the article into spoken narration before initialization. The user can review the narration against the saved article. This slice uses local text files, with URL and document ingestion left to their own workflows.

## 3. Execution steps

1. Add CLI tests for a valid article, invalid source text, and compatibility with a script-only project.
2. Extend initialization to save the original article with the draft and include it in the existing failure cleanup.
3. Document the handoff from article to Codex draft to scene review and exercise it with a short article.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/script_intake.py` | Modify | Accept, validate, and save the article during draft creation |
| `tests/test_script_intake.py` | Modify | Exercise the article and script-only CLI paths |
| `docs/planning/tasks/ph05/README.md` | Modify | Document the verified article workflow |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Article is unreadable, empty, or invalid UTF-8 | Identify the article in the error and leave the draft destination absent |
| Scene spans were calculated from the article instead of the narration | Show the existing span diagnostic when those offsets fail narration validation |
| Destination already exists | Refuse initialization and preserve the existing files |

## 6. Verification scenarios

1. Initialize with an article and a shorter, differently worded narration. Compare both source files with their saved copies byte for byte. Verify that the scene excerpts reconstruct the narration.
2. Change one scene's visual intent and rerun validation. Verify the article, narration, and other scene values.
3. Try an empty and an invalid UTF-8 article, then run validation and review on a script-only draft. Confirm the expected diagnostics and compatibility.

## 7. Execution results

The CLI accepts `--article` and preserves its source bytes separately from the narration. The CLI tests verify both copies, narration-based scene review, a scene-only edit, script-only compatibility, and rejection of unreadable, empty, and invalid UTF-8 articles before draft creation.
