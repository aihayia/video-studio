# PH05-T15 — Start a draft from a programming topic

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat.

The current intake workflows start with narration or source material. Add a topic workflow so a user can provide a programming question or concept, review Codex's research and narration, and keep those inputs alongside the storyboard.

## 1. Outcome and acceptance criteria

- Start with a topic such as “How does a hash table resolve collisions?”
- Use the production skill to identify the audience and explanation goal, verify technical claims against primary sources, and develop a worked example, narration, and scene proposal for review.
- Initialize a draft that keeps the topic and research notes alongside the reviewed narration and storyboard. Review and revise individual scenes using the existing CLI.
- Reject an empty topic, missing or invalid research notes, or conflicting source options before creating a draft.

## 2. Proposed behavior and integration

Extend the existing `python -m scripts.script_intake init` command with `--topic` and `--research-notes`. Put `--topic` in the existing source selection group with `--article` and `--document`. Require the research notes file when a topic is given and save it as `research-notes.md`. Save the supplied topic as `source-topic.txt`.

Codex prepares the research, narration, and scene proposal using the existing production workflow. The CLI validates the supplied text and scene spans and reuses the current draft creation and cleanup logic. During review, the user can refer back to the saved research notes for the audience, checked claims, source links, and worked example.

## 3. Execution steps

1. Add CLI tests for topic initialization, Unicode input, missing research notes, and conflicting source options.
2. Extend initialization and reuse the existing UTF-8, scene validation, and draft creation paths.
3. Exercise the workflow on a small programming topic and document how to review the resulting draft.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/script_intake.py` | Modify | Accept the topic and research notes during initialization |
| `tests/test_script_intake.py` | Modify | Verify topic drafts and existing source options |
| `docs/planning/tasks/ph05/README.md` | Modify | Document the verified workflow |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Topic is empty or whitespace | Identify the missing topic and leave the destination absent |
| Research notes are missing, empty, or invalid UTF-8 | Identify the notes and stop before creating the draft |
| Topic is combined with an article or document | Report the conflicting source options |
| Destination already exists | Preserve the existing draft |

## 6. Verification scenarios

1. Research a short programming topic, review the narration and scene proposal, initialize the draft, and compare the saved topic and research notes with their inputs.
2. Review the scenes and confirm their excerpts reconstruct the narration. Edit one scene's visual intent and verify the other scene values remain unchanged.
3. Exercise invalid topic and notes inputs and conflicting source options. Rerun the script, article, and document intake tests.

## 7. Execution results

The CLI saves the supplied topic and research notes beside the reviewed narration and storyboard. It verifies the notes are nonempty UTF-8 and rejects conflicting source options.

The hash table demo created a two-scene draft, verified that 7 and 12 both map to bucket 2 in the example, and validated a change to the lookup scene's visual intent. The source topic and research notes matched the inputs. [NIST Dictionary of Algorithms and Data Structures](https://xlinux.nist.gov/dads/HTML/hashtab.html)

All 16 Python tests passed with local FFprobe, including topic validation and the other three intake paths.
