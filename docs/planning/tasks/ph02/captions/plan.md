# PH02-T04 — Add captions to the scratch animatic

- **Phase** [PH02 — Database Index pilot](../README.md)

The native animatic has verified scene cuts and scratch narration. This task adds phrase captions for review at draft portrait size.

## 1. Goal and acceptance

Caption every storyboard line in spoken order without crossing scene boundaries. Export a captioned MP4 and a WebVTT file while retaining the 90-second edit.

## 2. Approach and integration points

Use Windows speech progress events for cue starts, Chromium for the transparent caption layer, and FFmpeg to composite it over the existing animatic. [Microsoft speech progress documentation](https://learn.microsoft.com/en-us/dotnet/api/system.speech.synthesis.speakprogresseventargs.audioposition?view=netframework-4.7.2)

## 3. Execution steps

1. Extract word offsets from the scratch voice.
2. Group the approved script into short phrases and composite the caption layer.
3. Check cue boundaries and inspect the export.

## 4. Files

Keep the caption page under `fixtures/database-index/`, tools under `scripts/`, and generated media in `.local-render/database-index/`.

## 5. Exceptions

Stop on missing timing data, a mismatch with the scratch narration, or display overflow. Time the final recording separately.

## 6. Verification

Compare caption text to the storyboard, check browser states at cue edges, and verify the 1,350-frame export and original audio stream.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ./scripts/measure-pilot-words.ps1
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
& ./.local-render/venv/Scripts/python.exe -B -m scripts.render_pilot_captions --chrome 'C:/Program Files/Google/Chrome/Application/chrome.exe' --ffmpeg $ffmpeg
```

## 7. Execution results

- Generated 30 captions from the approved six-scene transcript. The timing read matched the scratch read in sample count and had waveform correlation above 0.999 in every scene.
- On this Windows installation, speech progress offsets were based on a 16 kHz clock while the WAV was 22.05 kHz. After conversion, three sampled phrase starts were within 12 ms of their corresponding waveform onsets in scene 02.
- Chromium checked the text immediately before each cue, at its start, and at its end. All 30 caption boxes fit the 360 × 640 safe area. A decoded frame at 47 seconds shows the middle-branch caption clear of the animation.
- `database-index-captioned.mp4` has 1,350 frames and 90 seconds of video and audio. The AAC packet hash matches the uncaptioned animatic. `database-index.vtt` provides the same cues as a separate file. Both outputs are under `.local-render/database-index/`. Both existing Python tests passed.
- The final voice, animation beat review, physical-phone review, and production-size export remain pending. The files are uncommitted because the daily branch script was blocked by existing working-tree changes.
