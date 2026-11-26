# Discovery method

## Inventory
Start from git-tracked first-party files plus material untracked app files. Exclude dependencies and build artifacts with a recorded reason (distinguish vendored code). Identify manifests, workspaces, entrypoints, tests, schema/migrations, services, UI, jobs, infrastructure. Resolve real source roots and generated code. Split large regions into bounded units with stable IDs. Sweep unmatched files at the end and find out why they were not assigned.

## Unit analysis
Per unit trace: public entrypoints and exported types; initialization and DI; callers and callees; owned models and migrations; tests; config and startup wiring. Classify internal / shared / external. Derive tech stack from versioned manifests **and** actual usage; write "not verified" instead of guessing versions. Unit is done when assigned files are accounted for, interfaces are backed by paths, dependencies are cross-checked on both consumer and provider side, and significant unknowns are explicit.

## Flow tracing
Find concrete triggers (route, UI action, CLI, job, consumer, callback, startup). Follow entrypoint → validation/transformation → domain decision → persistence/events/side effects → output, across call boundaries, including error, timeout, retry, async dispatch and idempotency where present. Record each cross-unit edge as from/to, transport, payload or schema, sync/async, failure behavior and file evidence. Unresolvable dynamic references are marked unresolved, never silently closed. For any segment that transforms, selects, aggregates, schedules, matches, filters or deduplicates data, open the real implementation, not just the signature.

## Validation
Each assertion cites a repo-relative path with symbol or line range at a recorded revision; verify the file exists; ideally add a test or config reference. For a unit to be `verified`: scope accounted for, responsibilities and contracts, main and important error/async flows, communication edges, docs linked, unknowns recorded. For project completion: zero unassigned in-scope files and no unresolved unit without an explicit blocker. Review generated docs for placeholders, empty tables, broken links and unsupported claims. After a revision change, revalidate affected evidence before keeping `verified`.
