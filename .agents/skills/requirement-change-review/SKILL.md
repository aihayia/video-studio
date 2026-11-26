---
name: requirement-change-review
description: Use for any new coding request that is not small and fully explicit. Turns the request into acceptance criteria, asks one batched round of questions about consequential unknowns, and gets explicit chat confirmation before changing a schema, algorithm, public contract, business flow or architecture. Skip for typos, renames, config tweaks and obvious single-file fixes.
---

# Requirement Clarification & Change Review

Keep it lightweight. Never guess a consequential business decision, and never create paperwork for routine work.

1. **Acceptance criteria.** Turn the goal into observable criteria, constraints and open assumptions. Compare with current behavior. Answer from the code first (`docs/architecture/index.yaml` and source) before asking the user anything.
2. **One batch of questions.** If material unknowns remain, ask them all at once: concise options, a suggested default where safe, and why each matters. Ask a second round only if the answers open new consequential questions. Anything still unresolved is reported as **blocked**; never silently assume it. Skip questions when the request is explicit enough.
3. **Impact check.** Look at data schema/migrations/indexes, algorithms and weights, business workflows, public contracts, architecture, compatibility, reliability and latency. Look for reusable code before proposing a new dependency or module.
4. **Consequential change?** If the request introduces or changes a solution/algorithm, schema or index with side effects, business flow, public contract or architecture choice, or deviates from earlier agreed requirements: present a short proposal in chat (current behavior, proposed change, alternatives and trade-offs, affected modules, migration/rollback, risks, acceptance tests) and **wait for explicit confirmation**. A revised proposal needs renewed confirmation. Record lasting architectural decisions as an ADR (see `architecture-docs`). Using an ordinary library or algorithm inside agreed scope is not a consequential change.
5. Otherwise implement within authorized scope. Use `task-decomposition` for a requested roadmap, starting a requested phase, or an explicit task request. Size alone does not authorize tasks. Keep acceptance criteria in chat or the existing canonical plan; do not add parallel trackers.

Done when ambiguity is resolved or explicitly blocked and approval was obtained only where genuinely needed. Never describe a proposal as implemented.
