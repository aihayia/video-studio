# PH03-T02 — Capture the explainer production workflow

- **Phase** [PH03 — Production skills and patterns](../README.md)

The Database Index pilot has a technically verified review cut and a library of five visual patterns. This task captures the reusable decisions behind that workflow in a repository skill.

## 1. Goal and acceptance

Create one skill that covers research, technical validation, script and storyboard, native animation, audio sync, and review. Link existing pilot examples and tools where they support a decision.

## 2. Approach and integration points

Keep the workflow together in one skill under the project design's `skills/` directory. Refer to the existing pilot records for commands instead of copying them. Treat local voice choices and optional transcription as decisions for each video.

## 3. Execution steps

1. Identify reusable practices from the storyboard, render, narration, captions, and review tasks.
2. Write the skill and link the source, configuration, and examples.
3. Validate the frontmatter and every local reference. Exercise the workflow on a separate example in the next task.

## 4. Files

The [production skill](../../../../../skills/programming-explainer-production/SKILL.md) is the entry point. This plan and the phase index track its status.

## 5. Exceptions

The skill is repository-local. It can be invoked by providing its path and is outside the current session's automatic skill catalog.

## 6. Verification

Validate the frontmatter and file references. Check that the skill supports all six production stages and records the distinction between local export and publication approval.

## 7. Execution results

- The skill covers all six stages and links to eight existing sources, configurations, and pilot records. A local check verified the required frontmatter, folder name, lack of unfinished placeholders, and all eight references.
- The bundled validator requires PyYAML, which is absent from the local environment. The frontmatter and link check used Python's standard library. Applying the workflow to a separate example remains pending.
- The daily branch script was blocked by existing working-tree changes, so this task is uncommitted.
