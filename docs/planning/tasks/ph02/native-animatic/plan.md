# PH02-T03 — Render the narrated native animatic

- **Phase** [PH02 — Database Index pilot](../README.md)
- **Authorization** The user asked to advance after the scratch narration task.

The approved storyboard and 90-second scratch WAV provide the edit points. This task turns the six scenes into a Manim draft so the lookup and narration can be reviewed together at phone size.

## 1. Goal and acceptance

Produce a 90-second, 360 × 640 draft MP4 with all six scenes, scratch audio, the table scan, the B-tree path back to the same result, a schematic cost graph, and the closing trade-off.

## 2. Approach and integration points

Use the existing theme, draft portrait profile and Manim adapter. Author native animation against the storyboard boundaries. Mux the scratch WAV with FFmpeg. This draft prepares the scene timing and layout for the live captions, production resolution and final audio pass.

## 3. Execution steps

1. Build the six native scenes and place their key actions within the corresponding speech windows.
2. Render through the engine registry and mux the local scratch WAV.
3. Verify stream timing and inspect frames from all six scenes at the draft dimensions.

## 4. Files

- `fixtures/database-index/native.py` holds the native animation.
- `scripts/render_database_index.py` renders and muxes the draft.
- Media is generated under `.local-render/database-index/`.

## 5. Exceptions

Fail if a scene overruns its storyboard window or if the completed render differs from the 90-second edit. The draft uses the local scratch voice.

## 6. Verification

Probe the final MP4 and review sampled frames from the scan, tree, cost sketch and the other scenes. Check that the two access paths display the same result.

```powershell
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
$ffprobe = (Get-ChildItem .local-render/ffmpeg -Filter ffprobe.exe -Recurse).FullName
& ./.local-render/venv/Scripts/python.exe -B -m scripts.render_database_index --ffmpeg $ffmpeg --ffprobe $ffprobe
```

## 7. Execution results

- `.local-render/database-index/database-index-animatic.mp4` contains 1,350 H.264 frames at 360 × 640 and 15 fps. FFprobe reported 90.000000 seconds for both the picture and 48 kHz AAC audio, starting at zero.
- Decoded frames changed at all five exact scene cuts. The first second of decoded narration in each scene correlated with the source WAV at greater than 0.99.
- Reviewed seven frames across the six scenes in `.local-render/database-index/animatic-review.png`. The sequential scan and B-tree lookup both show `42` and `84.00`. The cost graph is labeled `Simplified growth`. The draft uses Segoe UI and Consolas available on this machine.
- A first render had the right 1,350 frames but Manim's segment timing shortened the reported stream by 0.326 ms. Aligning the two fractional transitions to whole frames and milliseconds restored exact timing without changing the adapter. Both existing tests passed.
- The live captions, phrase-level sync review, physical-phone review, publication voice, and 1080 × 1920 export remain pending. The daily branch script was blocked by earlier working-tree changes, so the task remains uncommitted.
