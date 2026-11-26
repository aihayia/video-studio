# PH02 — Database Index pilot

[Implementation roadmap](../../implementation-plan.md)

| Task | Depends on | Acceptance | Status |
|---|---|---|---|
| [PH02-T01 — Draft the concept and storyboard](storyboard/plan.md) | PH01 | Six timed scenes with a coherent query, correct index traversal, and visuals sized for portrait review. | Complete |
| [PH02-T02 — Time the pilot narration](narration/plan.md) | PH02-T01 | Generate and verify a 90-second scratch track with all six lines within their scene windows. | Complete for animatic |
| [PH02-T03 — Render the narrated native animatic](native-animatic/plan.md) | PH02-T02 | Export all six native scenes with scratch narration and verify scene boundaries. | Complete |
| [PH02-T04 — Add captions to the scratch animatic](captions/plan.md) | PH02-T03 | Export a 90-second captioned MP4 and WebVTT file timed to the scratch narration. | Complete |
| [PH02-T05 — Align visual beats to narration](beat-sync/plan.md) | PH02-T04 | Verify the key picture changes begin during their corresponding speech cues. | Complete for scratch audio |

## End-to-end flow

1. Review the [concept and storyboard](storyboard/plan.md) against the intended audience and technical explanation. Approved.
2. Measure [scratch narration](narration/plan.md) and verify the scene boundaries. Complete for the animatic. Final recording and publication rights are pending.
3. Render the table scan and index simulation in Manim, assemble the portrait scenes with scratch audio, and composite [Chromium captions](captions/plan.md). Complete for the animatic. Final audio and the matching cue pass are pending.
4. Verify [visual beat timing](beat-sync/plan.md), technical accuracy, and phone legibility, then export a 1080 × 1920 MP4 for publication review. Scratch timing is verified. Phone review and production export are pending.
