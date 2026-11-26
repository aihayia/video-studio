# Readable plans: explain the work, then the implementation

This reference illustrates presentation, not project requirements or approval. Use real source and confirmed requirements when writing an actual plan. Keep the existing solution and verification section structure.

## Bad → good example

**Hypothetical source requirement:** A service has no health endpoint. Add `GET /health` returning HTTP 200 and JSON `{"status":"ok"}` while the service is running. Checking database or other dependency availability is outside this hypothetical request. These details are supplied for the example, not inferred from a real repository.

**Bad:**

> Implement an operational liveness contract through an HTTP handler with deterministic status serialization, route registration and response assertions. Preserve runtime semantics and avoid expanding readiness responsibilities.

**Good:**

> The service currently has no endpoint for checking whether it can respond to an HTTP request. This task adds `GET /health`. A caller will receive HTTP 200 and `{"status":"ok"}` when the service responds.
>
> **Request → health endpoint → status response**
>
> **Return the service status**
>
> - Accept `GET /health`.
> - Return HTTP 200 with JSON `{"status":"ok"}`.
> - **Acceptance:** Start the service and request `/health`. Check the status code and JSON body against those values.
>
> **Keep dependency checks outside this endpoint**
>
> - Do not query the database or other services from this handler.
> - **Acceptance:** In an isolated test, make dependency access fail if called. Request `/health` and confirm the response still matches the requirement without accessing a dependency.

The good version keeps the technical requirements but names the action and observable result directly. It does not invent a deployment rationale or claim the endpoint has already been built. A single-step task does not need an elaborate flow diagram; the line above is enough.

## Apply the pattern within the seven sections

Start with current behavior, the change and the expected result. Add a glossary only when it helps readers look up terms; explain terms in context first. Use the user's language for the actual plan.

### 1. Goal and acceptance criteria

Group requirements by behavior, as in the example above. Give each group an observable acceptance check. Do not combine route registration, serialization, error handling, scope and test commands into one sentence.

### 2. Proposed solution and integration points

Describe where the change belongs after inspecting the real application. For the hypothetical example, the HTTP routing setup and handler would be the integration points; their actual symbols and paths are unknown.

Use plain-language names before code names. Keep algorithms and implementation details in their existing subsections. Present alternatives only when a real decision needs approval. Include a reason only when supported by the source; label an inference as an inference.

Do not copy this example's endpoint behavior into another project. A real health endpoint may have different confirmed requirements.

### 3. Sequential implementation steps

1. Add a behavior test for the required status and JSON body.
2. Register the endpoint and implement its response using the application's existing HTTP conventions.
3. Run the response and dependency-isolation checks.

These are proposed steps, not execution results. Real plans should use steps appropriate to their scope rather than copying a fixed count.

### 4. Expected file changes

Use a table of actual paths, change types and purposes. If a file does not exist yet, label it as proposed. No paths are supplied here because this hypothetical example has no repository.

### 5. Exceptions and risks

Pair relevant situations with expected behavior. Do not add speculative failure cases to fill the section.

| Situation in this example | Expected behavior |
|---|---|
| A database or another dependency is unavailable | The handler does not access it; the required response is unchanged |

This is a supplied requirement of the hypothetical example, not a universal health-check policy.

### 6. Verification scenarios

| Action | Observable result |
|---|---|
| Start the service and request `GET /health` | HTTP 200 and JSON `{"status":"ok"}` |
| Run the handler with dependency access configured to fail if invoked | Same response, with no dependency access |

Keep implementation-specific test commands here once verified against the actual project. Do not invent an executable command for this hypothetical example. A handler test does not establish production readiness or dependency health.

### 7. Execution results

No implementation or checks have been performed for this hypothetical example. An actual plan records changes and real command output after execution, distinguishing passed, failed and unverified criteria.

## Final reading check

Read only the opening and behavior-group headings. The reader should be able to identify the change and expected outcome. Then check the technical detail against source, current decisions, scope and evidence. A clearer rewrite must not silently change requirements or treat a proposed behavior as implemented.
