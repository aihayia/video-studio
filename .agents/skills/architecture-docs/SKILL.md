---
name: architecture-docs
description: Use before implementing any non-trivial change to find reusable code and check the project's architecture notes (REUSE / EXTEND / CREATE); after a verified change to update only the architecture facts that changed; and when docs/architecture/index.yaml is missing or not_initialized to offer creating architecture docs. Also use when the user asks to document, bootstrap or update architecture, even if they don't say "architecture-docs".
---

# Architecture Docs

`docs/architecture/` is the project's verified memory: Markdown + `index.yaml` are the source, `index.html` is an optional generated viewer. Docs describe what source *does*, never what someone hoped it does. Source code wins any conflict.

## 1. Before coding (non-trivial changes)

1. Read `docs/architecture/index.yaml` and only the module/flow/data-model pages relevant to the request. If docs are missing, search the code directly.
2. Verify every symbol and path you rely on against current source: open definitions, call sites and tests.
3. Decide **REUSE / EXTEND / CREATE** and say it in one or two sentences. Challenge any new component that looks like an existing one.
4. Check `mechanisms/` before touching caching, indexing, ranking, concurrency, or other performance-sensitive code.

## 2. Initialize (only when docs are missing)

Trigger: `index.yaml` absent or `status: not_initialized`, and the user has not declined for this request.

1. Ask once, in the user's language, whether to create architecture docs. If they decline, continue the task and do not ask again.
2. **Greenfield** (no product code): ask together for functional requirements, non-functional requirements (scale, latency, security, hosting, budget) and constraints. Do not invent missing answers. Propose an architecture and get approval before implementation; record new decisions as ADRs.
3. **Existing codebase**: follow `../architecture-discovery/SKILL.md`. Ask only what source cannot answer.
4. Follow [doc-structure.md](references/doc-structure.md) for reader navigation, concise pages and optional guides/runbooks/reference. New projects use overview.md and decisions/; preserve existing names without parallel copies. Keep a requested planning/implementation-plan.md; never scaffold tasks. Read [examples.md](references/examples.md) when generating docs. Canonical templates are bundled in this skill under `assets/templates/`; use them directly if the installed `docs/architecture/_templates/` copy is absent. Create pages only for things that exist. Start with `docs/README.md` and `overview.md`; add modules and other detail only when useful. No empty or sample pages.
5. Do not change application code while bootstrapping.

Page content rules: [doc-structure.md](references/doc-structure.md). Diagram rules: [documentation-policy.md](references/documentation-policy.md). When writing diagrams, read the relevant [diagram examples](references/diagram-examples.md); select only views that help the reader.

For a multi-stage user journey or processing pipeline, include a short end-to-end flow and explain why each significant step is needed, following the flow guidance in `doc-structure.md`. State the concrete purpose, input/output and relevant failure boundary; distinguish implemented steps from planned ones. Do not turn an example pipeline into mandatory architecture or invent historical rationale. Ordinary module pages should link the canonical flow rather than duplicate it.

## 3. After a verified change (end of each slice)

Compare `git diff` with affected pages. Update only changed facts, source links and `index.yaml` entries (including moved or removed paths). If nothing architectural changed, change nothing and say "no doc impact" in one line in the progress update or final reply. Do not rewrite docs after a trivial fix. After a large feature, cross-check the related pages once for consistency.

## 4. Honesty rules

- Label every page `proposed | partial | implemented` (`verified` in `index.yaml` only after checking against source).
- Pre-existing decisions: cite evidence or write "rationale unknown". Never invent history, benchmarks or intent.
- HTML viewer is optional: `node docs/architecture/build_arch_docs.js` writes `index.html` (Mermaid loads from a CDN). Run it only if the user wants the viewer, and never claim it was generated if it was not.
