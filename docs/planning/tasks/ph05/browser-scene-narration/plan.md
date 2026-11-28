# Generate scene narration from an approved video script

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Approved in chat.

The New video screen saves an approved script and an editable scene plan. The existing assembler accepts one local PCM WAV per scene. Connect those steps by generating and reviewing narration from each scene card.

## 1. Outcome and acceptance criteria

- Choose a configured narration voice for the draft and generate a WAV for one saved scene using the exact narration excerpt from the approved script. Show the chosen voice and measured duration, and offer browser playback and download.
- Generate missing takes without regenerating successful takes. If generation fails, keep the last successful take and allow a retry for the failed scene.
- Keep a take available after reload while the scene's narration and voice match. A script revision that changes a scene's text makes its old take unavailable for the new scene.
- Compare the measured duration with the scene estimate. Show an overrun and let the user edit the estimate explicitly. The assembler continues to check against the actual rendered picture length.
- Use the assembler's `scene-<id>.wav` filenames.

## 2. Proposed approach and integration

Use OpenMontage's provider and voice selection as a workflow reference. Offer the following local options, with each configured voice labeled by language and engine.

| Narration language | Engine |
|---|---|
| English | Kokoro-82M |
| Vietnamese | VieNeu-TTS v3 Turbo ONNX FP32 |
| Vietnamese | ZeroTTS |

Adapt the [existing pilot Kokoro workflow](../../../../../scripts/synthesize-pilot-narration.mjs) to synthesize a single scene's approved text. Give each Vietnamese engine its own adapter. Save the selected engine and voice on the draft so all scenes use the same selection. Identify unavailable local models or runtimes in the picker.

Reuse the existing browser draft revision check. Associate each take with the exact scene excerpt and voice. Stage the received WAV, validate that it is PCM, measure duration from the audio, then publish the take only if the matching scene is still current. Reuse the [draft assembler's narration input](../narrated-draft-preview/plan.md) for the downstream file contract.

## 3. Execution steps

1. Add API tests for approved narration, successful WAV generation, failed generation, stale edits, and incorrect audio.
2. Add the speech provider, write validated takes to the draft's local storage, and serve them only through the local draft server.
3. Add per-scene playback, duration feedback, and buttons for generating one or all missing takes.
4. Verify a generated PCM WAV through the existing assembler and run the editor regressions.

## 4. Expected files

| Area | Change |
|---|---|
| `scripts/video-draft.mjs` and speech provider module | Persist scene takes and their provenance. |
| `scripts/preview-editor.mjs` | Add local narration generation and playback routes. |
| `editor/new-video.jsx` | Add narration controls to scene cards. |
| `tests/video-draft.test.mjs` | Cover the draft approval and narration workflow. |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Script is unapproved or scenes have not been generated | Narration generation is unavailable. |
| A selected engine or voice model is unavailable | Identify the missing dependency and keep the draft usable. |
| Provider fails or returns invalid audio | Report the scene error and preserve the current take. |
| User changes the script while synthesis runs | Discard the stale result. |
| Take exceeds the scene estimate | Show the measured duration and the overrun. |

## 6. Verification scenarios

1. Generate two takes, listen and download, reload, and see both saved durations.
2. Simulate a failed provider call and retry just that scene.
3. Approve changed wording while a generation request is pending and verify the old take does not attach to the new script.
4. Pass the generated WAV directory to `scripts.assemble_draft_preview` with an appropriately sized render. Verify aligned narration.
5. Generate an English sample with Kokoro-82M and Vietnamese samples with VieNeu-TTS v3 Turbo ONNX FP32 and ZeroTTS. Verify playable PCM WAV output for each engine and verify the selected engine survives reload.

## 7. Execution results

Implemented per-draft voice selection and per-scene WAV generation, playback, download, duration feedback, and batch generation of missing takes. Draft updates reject stale synthesis results. The local engine adapters normalize their output to 48 kHz mono signed 16-bit PCM.

Real smoke tests produced English Kokoro audio (2.475 s) and Vietnamese audio from VieNeu-TTS v3 Turbo ONNX FP32 (2.4 s) and ZeroTTS (2.88 s). The existing draft assembler accepted the Kokoro take and published a 60-frame preview with four seconds of aligned audio. The editor suite passed 20 tests with one optional Docker Hook test skipped.
