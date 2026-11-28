# PH05-T14 — Start a draft from a Word document

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat for the `.docx` scope.

Article intake starts with plain text. Add a workflow for a local Word document so Codex can use its body text to prepare narration and a scene proposal. The draft keeps the document, the extracted text, and the reviewed narration.

## 1. Outcome and acceptance criteria

- Extract body paragraphs and table text from a local `.docx` in reading order. Show the text before the user reviews the adapted narration.
- Initialize a draft with the original document bytes, the extracted UTF-8 text, and the existing narration and storyboard files.
- Review and revise scenes through the existing CLI. Scene spans refer to the reviewed narration.
- Report invalid or textless documents before creating the draft. Existing article and script drafts remain valid.

## 2. Proposed behavior and integration

Extend `scripts.script_intake` with an `extract-document` command and a `--document` option on `init`. Reuse the same extraction routine in both paths. Treat `--document` and `--article` as alternative inputs. Keep the original as `source-document.docx` and the extracted text as `source-document.txt`, using the current draft creation and cleanup path.

Read the Word body XML directly from the archive with Python's standard library. Preserve body order, paragraph breaks, tabs, and hard line breaks. Include table cells in row order. This slice covers text in the main body. Text embedded in images, headers, footers, and comments belongs to a later workflow, as do PDF and legacy Word files.

## 3. Execution steps

1. Add CLI scenarios for a document with paragraphs and a table, an invalid archive, and a document with an empty body.
2. Implement text extraction and reuse it during draft initialization.
3. Exercise the workflow from extraction through scene review and document the commands.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/script_intake.py` | Modify | Add document extraction and initialization options |
| `tests/test_script_intake.py` | Modify | Verify extraction order, byte preservation, and errors |
| `docs/planning/tasks/ph05/README.md` | Modify | Document the verified workflow |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Unreadable file, invalid archive, or missing body XML | Identify the document and stop before draft creation |
| Body contains only whitespace or images | Report that there is no extractable body text |
| Both source options are supplied | Report the conflicting inputs |

## 6. Verification scenarios

1. Extract a document with accented text, a table, and paragraphs around the table. Compare the output with the expected text order.
2. Initialize from the document and a separately drafted narration. Compare the original bytes and extracted text with the stored copies, then verify that scene review reconstructs the narration.
3. Try invalid, unsupported, and textless documents. Verify that the command reports each error and leaves the destination absent. Rerun the article and script regression tests.

## 7. Execution results

The CLI extracts body paragraphs, tabs, hard line breaks, and table cells in order. The body XML is limited to 16 MiB before extraction. Draft initialization saves both the original document and the extracted text.

The CLI tests cover Unicode text, paragraph and table order, source preservation, narration-based scene review, invalid inputs, and article and script compatibility. The Python suite passed all 14 tests with local FFprobe.
