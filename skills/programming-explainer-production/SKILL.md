---
name: programming-explainer-production
description: Produce or revise a programming explainer video in this repository, from a topic, source material, or script through technical review, storyboard, native animation, narration sync, and local export.
---

# Programming explainer production

## Research and storyboard

1. Start from the supplied topic, source material, or script. Preserve supplied narration unless the user asks to edit it. Identify the audience, intended understanding, and review deliverable that apply to this request.
2. Verify technical claims with primary sources. Use a concrete example with known inputs, intermediate states, and output. Independently trace the example before authoring motion. Label a schematic performance comparison as a model and name the quantity it compares.
3. Give each scene one explanation goal, a time window, narration or caption text, and the visual change that demonstrates the claim. Carry a stable value or object label across cuts when it helps the viewer follow the example. Use the [visual pattern library](../../knowledge/visual_patterns/README.md) to choose the motion that conveys the state change.
4. Present creative decisions that still need user review before producing the dependent scenes. Continue independent preparation when review is pending. For an example of the handoff, see the [Database Index storyboard](../../docs/planning/tasks/ph02/storyboard/plan.md).

## Animation and timing

- Reuse the [render profiles](../../configs/render_profiles/defaults.toml), [shared theme](../../configs/themes/default.json), and [Manim registry](../../src/engines/registry.py). Keep native scene files separate from animation cues and captions. The existing pilot has a manually authored runner. Read it before introducing another entry point for that pilot.
- Start with the draft portrait profile for layout and timing checks. Use the production portrait profile for the 1080 × 1920 review export when the draft is ready. Keep the preview and export on the same frame rate for each profile run and compare frames at cuts and transitions.
- Place explanation beats against measured speech or caption cues. If the narration changes, remeasure every affected scene and update its visual and caption timing together. Preserving reviewed cue starts is an option when the replacement read fits with reasonable tempo and pauses. Listen to the result before accepting synthesis or any tempo adjustment.
- Keep computationally expensive optional checks optional. A local scratch read can unblock timing. If the user skips automatic transcription, use waveform checks where useful and report whether listening review occurred.
- For reproduction commands and what was actually verified, read the applicable [native animatic](../../docs/planning/tasks/ph02/native-animatic/plan.md), [caption](../../docs/planning/tasks/ph02/captions/plan.md), or [production export](../../docs/planning/tasks/ph02/production-review/plan.md) record.

## Review and handoff

- Check the technical example again against decoded frames. Inspect at least the cuts, the moment a key state changes, and the final result. For captioned renders, check the longest cue and the smallest diagram labels at phone display size. Record actual device playback separately when available.
- Confirm frame count, resolution, rate, starting timestamps, stream duration, and complete decode. When replacing audio only, compare the picture and cue outputs to the reviewed cut. Record what was measured and what still needs listening or visual review.
- Track sources and usage terms for narration, fonts, and external assets used in the actual cut. Review assets independently of the render's technical quality. Use a separate export for scratch or review audio when a final take remains pending.
- Save local exports with the requested caption and cover files. Link the actual artifacts and report remaining review items. Publishing or sending the files requires the user's authorization for that action.
