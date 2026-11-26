---
name: architecture-discovery
description: Use when the user asks for a deep architecture study, audit or onboarding of an existing codebase, or when architecture-docs hands off an existing project for initialization. Builds resumable, evidence-grounded docs by inventorying files and tracing real execution paths. Do not use for ordinary coding tasks.
---

# Architecture Discovery

Resumable study of an existing repository. A script tracks files, hashes and status; **you** do the semantic reading. Script output being green never means the code is understood.

Roots: project root = parent of `AGENTS.md`; docs = `docs/architecture/` (see `../architecture-docs/references/` for page and diagram rules); state = `docs/architecture/.discovery/checkpoint.json`. Do not change application source.

Method details: [method.md](references/method.md). Optional deep dive for hot paths: [mechanism-analysis.md](references/mechanism-analysis.md).

## Workflow

1. **Resume first.** Read the checkpoint and `index.yaml` if present. Run `python3 .agents/skills/architecture-discovery/scripts/discovery.py init --root .` (first time) or `sync --root .` (to pick up new/changed files without losing evidence), then `status`. Without Python, keep the same JSON by hand and say coverage is manual.
2. **Structural pass.** Group all in-scope first-party files into units (module, service, UI, job, schema, config, tests) with `add-unit` / `assign`. Explain any exclusion. Do not assume folders equal modules; confirm via imports and wiring.
3. **Behavioral pass.** From each real entrypoint (HTTP, UI, CLI, scheduler, consumer, startup) follow the call path, data/state changes, async boundaries and error branches. Discovered queues, jobs and adapters become new units.
4. **Per unit:** read the code, then write or update its page(s) from `_templates/`: concise role, operations, guarantees, dependencies, reuse and unknowns. Put execution steps in flows and non-obvious techniques in mechanisms. Keep full inventory/analysis in the checkpoint, not repeated in reader pages.
5. **Checkpoint after each unit:**
   `discovery.py review-mechanisms --unit <id> --files <paths you read> --note "<paths examined; findings or 'no notable mechanism' and where you looked>"`
   then `discovery.py mark --unit <id> --status documented|verified|blocked --files ... --docs docs/architecture/... --note "..."`.
   `review-mechanisms` is a record of what you read, not proof of anything. Mark `verified` only after checking links and source at the current revision and listing unexamined paths in the note.
6. **Audit.** Run `discovery.py audit --root .`. Do not claim full coverage while any in-scope file is unassigned or any unit unfinished. On later source changes run `sync`; reuse completed work whose files did not change.

## Non-negotiable
- Two separate coverage dimensions: files classified, and behavior traced. 100% of the first does not imply the second.
- No speculative patterns (an interface is not automatically Strategy), invented rationale, benchmarks or runtime guarantees. Keep observed evidence, inference and user-confirmed decisions separate.
- If blocked by dynamic wiring, missing code or context limits, save pending work in the checkpoint and say so rather than guessing.
