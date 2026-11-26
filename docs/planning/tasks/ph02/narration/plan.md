# PH02-T02 — Time the pilot narration

- **Phase** [PH02 — Database Index pilot](../README.md)
- **Approval** The user replied “ok next” to the storyboard review. This task uses the approved English lines for a local animatic read.

The [storyboard](../storyboard/plan.md) establishes six scene windows. A scratch WAV will show how much of each window the narration occupies and give the animatic an audio track to cut against.

## 1. Goal and acceptance

- Synthesize all six approved lines and measure each clip before padding.
- Keep each line within its scene window without trimming speech or changing the script.
- Assemble a 90-second 48 kHz mono WAV and report the narration duration and remaining time in each scene.
- Record the publication audio decision and what still needs clearance.

## 2. Approach and integration points

Use the installed Microsoft Zira Desktop voice through Windows SAPI for scratch timing. Generate each scene from its storyboard line, resample to 48 kHz, and pad the remaining scene time with silence. Keep the storyboard as the source for both text and scene windows. Use original human narration for the publication cut once an authorized recording is available, then remeasure and check sync against that recording.

## 3. Execution steps

1. Read the scene text and time ranges from the storyboard.
2. Synthesize each line and measure the resulting WAV.
3. Assemble the scratch track, inspect all boundaries, and record the audio decision.

## 4. Files

`scripts/render-pilot-narration.ps1` generates the scratch tracks and timing data under `.local-render/database-index/`. This plan and the phase index record the results.

## 5. Exceptions

Fail with the scene number if synthesis produces an empty clip or the audio overruns a scene. Keep SAPI output limited to local review while publication rights are unresolved.

## 6. Verification

Run the script against the approved storyboard. Inspect the scene report, probe the assembled WAV, and independently check that each scene contains voiced audio followed by silence up to the next boundary.

```powershell
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
$ffprobe = (Get-ChildItem .local-render/ffmpeg -Filter ffprobe.exe -Recurse).FullName
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ./scripts/render-pilot-narration.ps1 -FFmpeg $ffmpeg -FFprobe $ffprobe
```

## 7. Execution results

The scratch read used Microsoft Zira Desktop at SAPI rate `-1`. The six source clips total about 75.7 seconds including the voice engine's pauses. Padding aligns the scratch track to the approved 90-second storyboard.

| Scene | Window (s) | Scratch clip (s) | Added silence (s) |
|---|---:|---:|---:|
| 01 | 0–5 | 4.019 | 0.981 |
| 02 | 5–20 | 12.872 | 2.128 |
| 03 | 20–40 | 15.862 | 4.138 |
| 04 | 40–65 | 20.022 | 4.978 |
| 05 | 65–85 | 18.337 | 1.663 |
| 06 | 85–90 | 4.614 | 0.386 |

- FFprobe reported exactly 90 seconds of mono 48 kHz PCM. An independent WAV sample check confirmed that each padded scene matches its segment in the assembled track byte for byte, contains voiced audio, and has a silent final 100 ms.
- The animatic track is `.local-render/database-index/narration-scratch.wav`. Measured timing is in `narration-timing.json` beside it. Scene 06 has the least margin, so time that line again with the final reading.
- Publication rights for the desktop voice remain unverified. The final cut needs an original human recording with publication permission and a fresh sync check.
- Windows SAPI synthesis required sandbox approval on this machine. The task remains uncommitted because the daily branch script was blocked by existing working-tree changes.
