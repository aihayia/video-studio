---
name: tdd
description: Use when implementing or fixing behavior that can be tested through a public interface, especially logic, APIs, parsers, state changes and bug fixes. Write a failing behavior test first, then the minimal implementation. Also use when the user mentions TDD, test-first or red-green-refactor.
---

# Test-Driven Development

Use the acceptance criteria agreed in the conversation (or the canonical implementation plan). If the right test boundary differs materially from what was agreed, ask before changing it.

For each behavior:
1. **Red**: write one focused test through the public interface. Derive expected values from the requirement or an independently worked example, never from the implementation's own calculation.
2. **Confirm the failure** is the intended one (missing or wrong behavior), not a broken fixture or environment.
3. **Green**: write only enough code to pass, and re-run.
4. **Refactor** within scope, keeping tests green.
5. Repeat in small vertical slices, then run the other checks the project requires.

Prefer real internal collaborators. Fake only external services, network, time, randomness and slow databases. Do not test private details unless they are an explicit contract. A test that cannot fail when the logic is wrong is worthless; never weaken an expectation just to get green without evidence the expectation was wrong.
