# Mechanism analysis (optional deep dive)

Use for hot paths and genuinely non-obvious code: custom algorithms, caching, indexing, ranking, concurrency control, batching, precomputation, early exits that change complexity. Skip for plain CRUD and glue code. A library import or an ordinary loop is not a mechanism, and an unfamiliar identifier is not evidence of what algorithm it implements.

1. Pick **one** concrete operation. Follow every meaningful call, branch, transformation, loop, storage access and exit, including error paths.
2. State the straightforward baseline (inputs, sizes, reads/writes, hops) without claiming it was ever implemented.
3. Describe what the code actually does: input → intermediate representation → control flow → output. Ask what work is avoided, cached, indexed, batched, shared or short-circuited.
4. Verify *how* it changes time, memory, I/O, correctness or reliability. Give complexity only when variables and behavior justify it; mark unmeasured performance as hypothesis. State the invariants it relies on.
5. Confirm with tests, config and edge cases. Cite `file:symbol` or line range.
6. Write `mechanisms/<slug>.md` for independently important findings and link it from module/flow pages. If you cannot reconstruct it, record a pending investigation instead of name-dropping.

Never invent author intent, benchmarks or complexity.
