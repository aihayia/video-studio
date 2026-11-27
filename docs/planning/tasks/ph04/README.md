# PH04 — Reusable components

[Implementation roadmap](../../implementation-plan.md)

| Task | Depends on | Acceptance | Status |
|---|---|---|---|
| [PH04-T01 — Extract the binary-search trace](binary-search-trace/plan.md) | PH03 workflow example | Independently test the search behavior and reproduce the existing render from the computed trace. | Complete |
| [PH04-T02 — Reuse the search trace across two layouts](search-layouts/plan.md) | PH04-T01 | Render a second scene in portrait and landscape and preserve the original portrait. | Complete |

## End-to-end flow

1. Move the binary-search trace into an engine-independent component. Complete.
2. Reuse the search trace in the [absent-target scene](search-layouts/plan.md) and verify both layouts. Complete.

This extraction uses the rendered examples. PH02 publication review remains open.
