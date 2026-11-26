# Reader-first documentation

Use this framework for any project; adapt language, names and depth to real source. Never copy sample technologies, guarantees or broken links.

## Layout

- docs/README.md: short navigation by reader need, linking only existing pages, including the requested plan.
- docs/architecture/overview.md: purpose, actors, module/source/responsibility links, stack with evidence, one useful high-level diagram.
- containers.md: runtime units/entrypoints/ports and a compact boundary contract table (transport, payload, sync/async, failures, evidence). Only when meaningful boundaries exist.
- modules/<domain>.md: role, main operations, guarantee/evidence table, dependencies and consumers, reusable symbols, limitations.
- flows/flow-NN-<action>.md: trigger/entrypoint and numbered execution trace with source symbols and failure branches inline. Text is sufficient; add a sequence diagram only when it clarifies timing.
- data-model/<domain>.md: entities/relationships, ownership, significant states/invariants, schema/migration evidence.
- mechanisms/<technique>.md: where it runs, concrete steps, consequential parameters, cost (or not measured), evidence. Only for non-obvious techniques; link from the relevant flow.
- decisions/ADR-NNN-<decision>.md: context, decision, rationale (confirmed/inferred/unknown), consequences and evidence. Supersede accepted decisions rather than rewriting history.
- docs/planning/implementation-plan.md: requested roadmap, concise phases; task breakdown only after the user requests doing a phase or directly requests tasks. Follow task-decomposition.
- docs/guides/: procedures; docs/runbooks/: symptom, diagnosis, recovery, verification; docs/reference/: lookup tables/config/contracts. Create only when useful.

## End-to-end flow: what happens and why

For a user journey or pipeline spanning several steps, start with its real trigger and follow it to its observable result. A short numbered list, arrow chain or diagram is enough for the overview; keep the level consistent. Then explain each significant step, using a compact table or short prose:

- **What happens:** the responsible component, input, action and output. Mark async/job/RPC boundaries where they affect the order or failure behavior.
- **Why it is needed:** the concrete invariant or capability it provides, or the specific failure it prevents. Avoid generic phrases such as "for reliability" without explaining what could go wrong.
- **Evidence and status:** cite source for implemented behavior; label partial/planned steps. Keep the full target flow in planning when it is not implemented, and link it from current architecture rather than drawing the target as though it already runs.
- **Important branches:** show observed rejection/cancellation/error handling; link details rather than repeating every code branch in the overview.

Distinguish a step's observable function from the historical reason a developer chose it. If a purpose is inferred, say so where material; if rationale is unknown, record unknown rather than inventing intent or a benchmark.

A logical overview does not require a separate function/service or repeated pass for every box. Conversion and validation may share a boundary. Explain ownership when adjacent layers check data; an unchanged value passing through another function is not by itself a reason to repeat the same validator.

Use the project's actual steps and language. The number/order of steps and optional techniques come from source/confirmed design, not from an example. For a single-step operation, a sentence can cover action and purpose; do not force a pipeline table onto every page.

## Keep it small

This layout is a vocabulary, not a directory checklist. Initialize README and overview, then only useful pages. Preserve a requested plan even before product code exists; future implementation stays separate from current architecture. Never scaffold tasks while generating docs.

One home per fact: module explains responsibility/reuse, flow explains execution, mechanism explains a non-obvious technique. Link rather than repeat. Omit empty headings and non-applicable fields. Prefer short prose, lists and compact tables. Do not export inventories, coverage audits or transcripts into reader docs; discovery internals stay in .discovery/. Avoid automatic registers, change records and milestone reports.

Architecture pages start with Status and Last verified (revision or unknown); add Source/Entry on the same line if useful. Cite path:symbol or source lines next to the claim, plus test/config when available. No duplicate evidence section for claims already sourced.

## Index and compatibility

index.yaml is a machine lookup, not another overview: entries {id, document, source_paths, status} for modules, flows, data_models, mechanisms, decisions; unresolved facts under unverified. Set partial/verified and verified_revision only after checking source.

New projects use overview.md and decisions/. Existing system-overview.md and adr/ remain readable; do not create parallel copies. Consolidate/rename only when requested, preserving unique content and fixing inbound links. Installation preserves project-authored docs.
