# Generate and render visuals for one draft scene

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Approved in chat.

The browser saves approved narration, scene directions, and local voice takes. The next step turns one scene's approved content into reviewable source for separate background, Manim, and live web layers. Start with one scene so the user can review the generated visuals and iterate before producing a full timeline.

## 1. Outcome and acceptance criteria

- On a saved scene card, generate source from its exact narration, goal, layer directions, and timing. When the scene has a saved WAV, give the generator its measured duration and require the preview to cover the whole take.
- Present separate editable source for the background, Manim, and live web layers. Saving edits and rendering are explicit actions. Reload restores the saved source for each layer.
- Render the saved Manim source as a transparent artifact. Preview it with its background and live web layers in stacking order, with seeking and the scene's narration. Support blank or solid-color backgrounds and browser-rendered background source in this slice. The [hybrid editor plan](../hybrid-layer-editor/plan.md) covers image backgrounds and timeline-level editing.
- Change only the web source and verify that the same Manim artifact is reused. A failed or stale render leaves the last successful preview available with its revision identified.

## 2. Proposed approach and integration

Reuse the browser's generation provider and draft revision checks. Extend the existing [restricted Manim worker pattern](../../../../../scripts/hook-worker.py) for draft scene renders. The Hook worker's fixed duration and opaque output are specific to the pilot. The draft scene renderer uses a fixed portrait profile for review and validates the resulting frame count and alpha artifact before publishing. Use the [hybrid capture fixture](../../../../../scripts/capture-hybrid.mjs) as the starting point for frame composition. Render active layers independently and use integer project frames for seeking.

Run generated Manim code only inside the restricted worker. Run generated web code inside an isolated frame with restricted access to the local server and network. Keep source, artifact, and preview revisions associated in the draft.

## 3. Execution steps

1. Test the saved scene source contract and stale-save behavior.
2. Add one-scene visual generation and separate source fields on the scene card.
3. Add a restricted render worker for transparent Manim and preview the scene stack in Chromium.
4. Verify seek, narration coverage, artifact reuse, and render failure recovery.

## 4. Expected files

| Area | Change |
|---|---|
| `scripts/video-draft.mjs` and `scripts/video-draft-ai.mjs` | Generate and persist the scene's layer sources. |
| `scripts/preview-editor.mjs` and draft render worker | Render and serve revision-bound artifacts. |
| `editor/` | Review the layer sources and preview a saved render. |
| `tests/` | Verify one rendered scene, including stacking and stale results. |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| The user edits the scene while generation or rendering runs | Reject a stale write and keep the last successful preview. |
| The worker or browser runtime fails | Show a layer-specific error and keep the saved source available for repair. |
| A layer is intentionally empty | Preview any remaining layers in their normal order. |
| Narration exceeds the scene estimate | Use a preview duration that covers the measured take. |

## 6. Verification scenarios

1. Generate and review a scene with a background, transparent Manim, live SVG, and existing WAV.
2. Save and reopen the source. Render and seek to known frames where the Manim and web graphics overlap.
3. Edit only the web source. Verify that the visible result changes and the Manim artifact hash stays the same.
4. Force a render failure and verify that the preceding successful preview remains playable.

## 7. Execution results

Implemented browser source generation and editing, transparent Manim rendering, and separate background, Manim, and live web preview layers. A render publishes only for its saved draft revision. A web-only edit reuses the Manim artifact when its source and frame count match.

The editor suite passed 22 tests with Docker enabled. A focused run of the final build also verified Manim alpha in Chrome, live layer seeking in both directions, and narration playback when the measured take is longer than the estimate. API checks cover stale and failed renders, and Chrome verifies that a broken web layer leaves the earlier preview playable. AI calls used a simulated provider.
