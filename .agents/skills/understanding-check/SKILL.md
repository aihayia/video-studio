---
name: understanding-check
description: Use only when the user asks to be quizzed on, tested about, or helped to truly understand code the AI wrote or changed (for example "kiểm tra tôi hiểu chưa", "quiz me on this change", "do I understand this diff"). Generates a few diff-specific questions, waits for the user's own answers, then grades them against the real code. Never run it automatically after a task.
---

# Understanding Check

Goal: find out whether the user can explain, maintain and defend the change, without relying on the AI. The user answers first; you do not.

## Phase 1: questions (`generate`)
1. Read the diff or the files the user names. Identify the 3-5 concepts that matter most.
2. Write **3-5 questions** (never more than 8). Every question names a specific file, function, type or line range from the diff. Cover, by priority: end-to-end flow; why this approach and trade-offs; failure/edge cases (races, leaks, timeouts, retries, duplicates, consistency); a language/framework pattern that matters here; and one "rewrite the skeleton of the critical part from memory".
3. No syntax trivia. Do not include answers, hints or code excerpts that give the answer away. Stop and wait.

## Phase 2: grading (`check`)
1. Read the user's answers and compare with the actual code, not with how the AI described it.
2. Mark each answer `CORRECT`, `PARTIAL` or `WRONG` and say exactly what was misunderstood, what assumption was missed, and how the code really behaves. Do not grade wording or memorized syntax.
3. Finish with four short lists: **understood well**, **misunderstood**, **should re-read** (file:symbol), and **knowledge to keep** (only things the user got wrong or was unsure about).
4. If the user wants it saved, append only the "knowledge to keep" items to `.agent-work/<work-id>/knowledge.md`. Do not copy the whole task.

Pass bar: the user can explain the flow, the rationale, the trade-offs and the failure cases, and sketch the critical part unaided.
