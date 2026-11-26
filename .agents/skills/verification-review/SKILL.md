---
name: verification-review
description: Use before claiming any task or feature is complete, and whenever implementation hits failures. Maps each agreed acceptance criterion to real evidence (tests, commands, manual checks), inspects the diff for red flags, and reports verified, failed and unverified items separately.
---

# Verification & Review

Inputs: the request, agreed acceptance criteria (conversation or the canonical implementation plan), the changed code, and the project's test/build config.

1. **Criteria → evidence.** Map every agreed criterion to the code that implements it and an observable test or manual check. If none exists, mark it *unverified*; never fabricate coverage.
2. **Read the diff.** Look for omitted requirements, duplicated code, scope creep, broken contracts, security and regression risk. Red flags: tests deleted, skipped or weakened; swallowed errors or blanket `try/catch`; `any` / `@ts-ignore` / lint suppressions; hard-coded values that make a test pass; unrequested refactors or config changes; new dependencies nobody approved.
3. **Run the checks** the project defines (tests, lint, typecheck, build, integration). Report the actual commands, outcomes and environment limits. Tests written from unconfirmed assumptions do not count as product requirements.
4. **Failures.** If the cause is understood and the fix is in scope, make a bounded fix and re-run the affected checks. For unclear cause use `diagnosing-bugs`. Escalate unclear business semantics, dangerous schema changes and repeated speculative fixes.
5. **Docs.** If architecture facts changed, update them via `architecture-docs`. Save concise results in the existing plan/checkpoint for multi-session work; do not create a separate evidence document.

Done: report **completed**, **failed** and **unverified** criteria separately, with exact blockers. Never say "works" without tool output behind it.
