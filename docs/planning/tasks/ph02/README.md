# PH02 — Database Index pilot

[Implementation roadmap](../../implementation-plan.md)

| Task | Depends on | Acceptance | Status |
|---|---|---|---|
| [PH02-T01 — Draft the concept and storyboard](storyboard/plan.md) | PH01 | Six timed scenes with a coherent query, correct index traversal, and visuals sized for portrait review. | Complete |
| [PH02-T02 — Time the pilot narration](narration/plan.md) | PH02-T01 | Generate and verify a 90-second scratch track with all six lines within their scene windows. | Complete for animatic |
| [PH02-T03 — Render the narrated native animatic](native-animatic/plan.md) | PH02-T02 | Export all six native scenes with scratch narration and verify scene boundaries. | Complete |
| [PH02-T04 — Add captions to the scratch animatic](captions/plan.md) | PH02-T03 | Export a 90-second captioned MP4 and WebVTT file timed to the scratch narration. | Complete |
| [PH02-T05 — Align visual beats to narration](beat-sync/plan.md) | PH02-T04 | Verify the key picture changes begin during their corresponding speech cues. | Complete for scratch audio |
| [PH02-T06 — Export the production-size review cut](production-review/plan.md) | PH02-T05 | Export and verify a 1080 × 1920, 30 fps review cut and inspect phone-size frames. | Complete for scratch audio |
| [PH02-T07 — Final narration and publication review](final-narration/plan.md) | PH02-T06 | Replace the scratch voice, verify timing and export, and review physical-phone playback. | Synthetic review cut verified. Listening and phone review pending. |
| [PH02-T08 — Prepare publication materials](publication-materials/plan.md) | PH02-T07 review cut | Prepare a matching cover, title and description and identify the review files. | Materials ready |

## End-to-end flow

1. Review the [concept and storyboard](storyboard/plan.md) against the intended audience and technical explanation. Approved.
2. Measure [scratch narration](narration/plan.md) and verify the scene boundaries. Fit the [synthetic take](final-narration/plan.md) to the reviewed phrase timings.
3. Render the table scan and index simulation in Manim, composite [Chromium captions](captions/plan.md), and assemble the portrait scenes with the fitted narration.
4. Verify [visual beat timing](beat-sync/plan.md), technical accuracy, and phone-size legibility. The [1080 × 1920 synthetic review cut](final-narration/plan.md) is ready. Listening, physical-phone playback, and publication approval are pending.
5. Assemble the [publication materials](publication-materials/plan.md). The cover, title and description are ready for review.
