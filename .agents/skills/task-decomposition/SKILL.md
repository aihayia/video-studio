---
name: task-decomposition
description: Use when the user requests a project plan, asks to start a phase, directly requests tasks, or resumes that work. Do not automatically create tasks for other coding requests.
---

# Phases, tasks and continuity

Read [planning-example.md](references/planning-example.md) when creating a roadmap or starting a phase.

## Project plan

Keep one canonical docs/planning/implementation-plan.md when a roadmap is requested. Reuse an existing plan instead of adding a parallel tracker. Record confirmed scope, a compact phase table (ID, outcome, dependencies, acceptance/verification, status) and decisions blocking a start. A phase describes an outcome, not a detailed backlog. Link canonical requirements rather than repeating them. Do not expand future phases into tasks, file lists, algorithms or long increments. Keep task details out of the main plan; it holds only phase-level scope, status and a link to the phase task index.

## Task creation boundary

- User asks to do/start a phase: inspect source and split only that phase into small independently verifiable tasks before implementation. Create a compact task index at `docs/planning/tasks/<phase>/README.md`, with task IDs/names, dependencies, acceptance, status and links to existing task plans. Keep this checklist out of the main plan.
- When that phase is planned, its README also provides the canonical end-to-end flow: trigger, main steps and result, with each significant step's purpose, implementation status and relevant task/source links. Use the phase's actual scope; do not copy PH01's steps or pre-create future phase folders. Task plans explain their own part and link this overview instead of duplicating the whole flow.
- User directly asks to create/split tasks: create only that scope.
- Other requests, including documentation generation and large coding requests: do not automatically create task IDs, task files or a backlog. A brief inline approach is sufficient.
- Asking to plan/split a phase does not authorize implementing it. Asking to do a phase authorizes preparing its task breakdown and plans, but implementation of each task still requires explicit approval of that task plan.

## Before each task

Read relevant source, then save a plan to `docs/planning/tasks/<phase>/<task>/plan.md` immediately before that task. Use stable project IDs/slugs; for an explicitly requested standalone task use a meaningful grouping, not an invented roadmap phase.

### Readable task plans

Use [task-plan-template.md](assets/task-plan-template.md) when creating or rewriting a task plan. Write in the user's language. The preferred layout is a title, Phase/Task/Approval metadata, and these seven numbered sections:

1. Mục tiêu & Tiêu chí nghiệm thu — explain the outcome, followed by observable acceptance criteria.
2. Giải pháp đề xuất & Điểm tích hợp — describe the approach and reuse/extension points; present alternatives only when an actual decision requires approval.
3. Các bước thực hiện tuần tự — numbered actions, in execution order, with short supporting bullets.
4. Các file dự kiến thay đổi — each path, New/Modify status, and purpose; proposed paths are not existing evidence.
5. Xử lý trường hợp ngoại lệ & Rủi ro — pair each relevant failure with its handling.
6. Kịch bản nghiệm thu — commands in fenced blocks with expected outcomes, or concrete manual scenarios.
7. Kết quả thực thi — actual changes, checks, limits and next step; before execution say that results are not available yet.

Keep all seven sections identifiable, but scale their length to the task; do not invent risks, commands or files to fill the template. Do not copy the example's framework, services, ports, task numbering or approval status into a different project. Approval metadata must reflect the actual chat decision.

For a plan spanning multiple components or contracts, read [reviewable-plan-example.md](references/reviewable-plan-example.md): summary, a task glossary, independently testable criteria, and explicit ownership of decisions/checks. These are writing patterns, not a requirement to add every subsection to every task.

### Write so readers understand the work before the implementation

- Open with a short paragraph explaining what the system does today, what this task changes, and what the result will be.
- For a workflow with multiple steps, add a single line showing the path from input to outcome.
- Group requirements under headings that describe behavior. Keep one requirement per sentence.
- Give each group acceptance criteria that a reviewer can observe.
- Use plain-language names first and code names afterward. Explain technical terms when first introduced. A glossary is for reference.
- Use numbered lists for sequences. Use tables to pair situations with expected behavior.
- Include a reason only when it helps evaluate a decision, and ground it in the source material. Label inferences explicitly. Do not add unsupported information.
- Present alternatives only when there is an actual decision requiring approval.
- Under “Out of scope,” include only work that readers could reasonably mistake for part of the task.
- Put implementation details in the solution and verification sections. Preserve the existing structure of those sections.
- Do not describe proposed work as implemented or unperformed checks as verified.
- Before presenting the plan, read only the opening paragraph and group headings: can the reader tell what is changing and what the expected outcome is?

See the hypothetical `/health` bad-to-good example in [reviewable-plan-example.md](references/reviewable-plan-example.md). Its requirements illustrate writing style; they are not defaults for real projects.

### Correctness before using a plan as a model

- Cross-check the current source, latest chat decisions and task dependencies before reusing a draft. A clearer rewrite can still restore an obsolete architecture, expand scope or contradict an agreed validation boundary. Report those conflicts; do not silently treat a formatting example as renewed product approval.
- Separate existing behavior (with real paths/symbols), confirmed decisions, proposed work and unresolved questions. Resolve questions already answered by source instead of asking the user; identify which remaining questions block this task and which belong to a later dependency.
- Give each important term one meaning. New IDs, hashes, revisions, states and options need their role, producer/consumer and lifecycle when these affect implementation. Do not introduce synonymous identifiers or carry undefined terms from an example.
- When several layers check data, name the owner, input/authority and timing of each check. Avoid repeating the same validation on an unchanged value in adjacent layers; explain a genuinely different trust, transformation or persistence boundary.
- Tie material acceptance claims to concrete scenarios: prerequisites, trigger, observable outcome and evidence. Label uncreated tests/commands as proposed. State what remains unverified if a real dependency is unavailable; a mock does not prove that dependency works.
- Preserve user-authored drafts during a review unless asked to rewrite them. Extract useful presentation patterns into the skill only after separating correctness issues; never promote project-specific policies, unresolved placeholders or old test counts into universal instructions.

Write for someone reviewing the plan, not only for its implementer:

- Keep nesting shallow. Use tables or short lists for file lists, metrics and limits.
- In section 2, add a short bulleted list under `Thuật toán & kỹ thuật sử dụng` when the task uses algorithms or processing techniques. List only the names actually proposed or reused for this task; no per-item rationale, comparisons, limits or verification details are required in this list. Keep those details in the existing relevant subsections and preserve the seven-section layout. If none apply, omit the list rather than inventing algorithms.
- When an algorithm or technique has decision logic that a reviewer needs to understand, make that logic explicit near the list or in the relevant solution subsection. Use the clearest form for the case: a formula, if/then rules, a decision table, short pseudocode or ordered processing steps. Name the necessary inputs/units, conditions (including boundary equality where relevant), outputs/state changes and failure behavior. Do not force every technique into one format or explain library internals unnecessarily. Preserve existing plan content; do not require a separate rationale/comparison per item. Use only established or explicitly proposed rules; mark unknown thresholds/weights/policies as unresolved instead of inventing them. Examples illustrate writing style, not reusable business requirements.
- Keep algorithm details, versions and resource limits in the relevant subsection, separate from the proposed outcome. Preserve consequential constraints without repeating them throughout the plan.
- Distinguish existing code, proposed work, unknowns and verified results. Never label an anticipated test as passed or an uncreated command as executable. When a verification tool is still to be built, describe its scenario and add the exact command once it exists.
- Use valid Markdown rather than escaped heading/list syntax. Separate sections with whitespace; horizontal rules are optional.
- Add a concise `Thuật ngữ` section (or equivalent in the user's language) only when readers need a reference for technical terms. Place it after the opening and before section 1. Omit it when unnecessary; do not add an empty glossary. Explain essential terms at first use even when a glossary exists. Preserve the seven numbered sections.
- Mark an unresolved issue as `[Cần chốt]` (or the user's language equivalent), explaining its consequence and how it will be resolved; the label itself neither requires user approval nor makes the draft ready to implement.

Persist the plan even for short tasks created through this workflow; chat summarizes and links it rather than replacing it. Detail the current task only; inspect and plan later tasks when they become current. Do not pre-create empty task folders. Resolve consequential unanswered decisions through requirement-change-review.

After writing the plan, summarize the approach, link the saved file, ask whether the user agrees, and wait for explicit approval before implementation, code changes or task execution. Reading source and preparing the plan may proceed before approval. A request to start the phase, silence or elapsed time is not task-plan approval. Record approval status accurately in the task plan. If scope, solution, algorithm or affected files change materially, revise the plan and obtain approval again before dependent implementation.

## Execute and resume

After approval, implement and verify the task. Keep actual checks/results, completed items, changed paths, blockers and next step in its `plan.md`, clearly separate from the proposed approach. Update task status in the phase README; update the main plan only when phase-level facts/status change. Do not automatically add progress/register/milestone/change documents. Reuse legacy .agent-work checkpoints when resuming rather than losing history.

Maintain the phase README's canonical flow when confirmed plan changes affect order, responsibilities or dependencies, and after verified implementation changes a step's behavior or status. Update only affected steps/purposes/links and reconcile the related task plans; architecture flow pages describe observed behavior and link the target plan. A planned change must remain labeled planned until verified; never leave conflicting copies or silently turn a design into an implemented flow.

Resume from the main phase plan, phase task index, current task plan/approval record and current source; inspect git status/revision when available, or state version control is unavailable. Revalidate affected work; old test results do not prove current validity. Stop only risky dependent actions when a conflict needs user input.
