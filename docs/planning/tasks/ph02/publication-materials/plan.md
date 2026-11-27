# PH02-T08 — Prepare the Database Index publication materials

- **Phase** [PH02 — Database Index pilot](../README.md)
- **Status** Materials ready for review. Playback and publication approval are pending.

The synthetic-voice review cut has been exported and technically verified. The user chose to skip automatic transcription. This task prepares the local materials needed to review the pilot before publishing.

## 1. Goal and acceptance

Prepare a title, a short description, and a portrait cover that match the video. Identify the exact video and caption files for review.

## 2. Title and description

**Title**  
How Database Indexes Work

**Description**  
How does a database find one order among millions? Follow the same SQL query through a sequential scan and a B-tree index. See how the index finds the right row, why the database may still choose a scan, and what faster lookups cost in storage and write work.

## 3. Execution steps

1. Use a frame from the pilot's index lookup to make the cover.
2. Check the cover at phone size and confirm the associated media and caption files.
3. Review the cut on a phone with audio before publication approval.

## 4. Files for review

All media is in `.local-render/database-index/`.

| File | Use |
|---|---|
| `database-index-synthetic-1080p-review.mp4` | 90-second portrait review cut with open captions |
| `database-index-synthetic.vtt` | Separate English captions for players that accept WebVTT |
| `database-index-cover.png` | 1080 × 1920 portrait cover |
| `database-index-cover-preview.png` | 360 × 640 cover preview |

## 5. Review points

The cover uses the original Manim animation and the pilot palette. The audio provenance is recorded in the [narration task](../final-narration/plan.md). On the intended player, listen for “B-tree,” the separator values, and the pacing after the lookup. Check that player controls leave the captions readable.

## 6. Verification

Confirm the cover dimensions and inspect the reduced copy. Match the frame's SQL, route, and result to the approved storyboard. Check that the named MP4 and WebVTT are present.

## 7. Execution results

- Created the portrait cover from the 55.3-second native frame and applied the publication title. At 360 × 640, the title, query, highlighted branch, and `84.00` result are legible.
- Confirmed the associated video and caption files are present. No transcription model was run for this task. Playback and publication approval remain pending.
- The daily branch script refused to switch with existing working-tree changes, so this task is uncommitted.
