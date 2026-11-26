---
name: diagnosing-bugs
description: Use when the user reports a bug, intermittent failure, flaky test or performance regression, or when a test/build fails and the cause is not obvious. Builds a reproducible check and tests targeted hypotheses before changing code. Use it instead of guessing at fixes.
---

# Diagnose a bug

Read the relevant code, callers, tests and architecture notes first. Diagnosis authorizes investigation, not unrelated edits.

1. **Symptom and expectation.** State the exact reported symptom and the expected behavior. Build the smallest check that detects it (test, HTTP request, CLI call, replay, isolated harness). Run it and record the actual result.
2. **Reduce.** Shrink the reproduction while keeping the symptom. For intermittent failures record trial count and reproduction rate; for performance, measure a baseline.
3. **Hypotheses.** When the cause is unclear, list a few falsifiable hypotheses and test the most informative first, changing one variable at a time. A simple bug needs only a direct, evidence-backed explanation.
4. **Fix.** Add a regression test at a boundary that exercises the real failure, watch it fail, apply the smallest fix, watch it pass. If no suitable boundary exists, say so and propose verification instead of silently skipping the test or refactoring architecture.
5. **Confirm.** Re-run the original scenario and related regressions. Remove only temporary instrumentation. Report the supported cause, actual outcomes and remaining uncertainty.

If you cannot reproduce it, separate hypotheses from findings, list what you tried and ask for the specific missing input. Do not claim a fix without evidence. Redact secrets from commands and logs. For unfamiliar APIs, check official docs or the library source instead of recalling from memory.
