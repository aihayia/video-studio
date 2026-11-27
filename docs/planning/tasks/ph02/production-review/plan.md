# PH02-T06 — Export the production-size review cut

- **Phase** [PH02 — Database Index pilot](../README.md)

The 360 × 640 animatic has scratch audio, captions, and verified visual timing. This task renders the same edit at the production portrait profile for phone review.

## 1. Goal and acceptance

Export 1080 × 1920 H.264 at 30 fps with exactly 2,700 frames. Preserve both 90-second streams and all 30 captions. Inspect each scene at phone display size.

## 2. Approach and integration points

Render native motion directly at the existing `production_portrait` preset. Capture the same caption layout in Chromium at a 3× device scale and composite with FFmpeg. Keep the draft invocation available.

## 3. Execution steps

1. Extend the two pilot runners with a production portrait option.
2. Render and composite the full-resolution scratch cut.
3. Decode the output and inspect the resulting frames and audio.

## 4. Files

Update the pilot render and caption scripts. Write exported media under `.local-render/database-index/`.

## 5. Exceptions

The review cut uses scratch narration. Final recording and on-device review remain separate checks.

## 6. Verification

Check resolution, frame rate, frame count, duration, scratch audio integrity and caption placement at phone display size.

```powershell
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
$ffprobe = (Get-ChildItem .local-render/ffmpeg -Filter ffprobe.exe -Recurse).FullName
& ./.local-render/venv/Scripts/python.exe -B -m scripts.render_database_index --profile production_portrait --ffmpeg $ffmpeg --ffprobe $ffprobe
& ./.local-render/venv/Scripts/python.exe -B -m scripts.render_pilot_captions --profile production_portrait --chrome 'C:/Program Files/Google/Chrome/Application/chrome.exe' --ffmpeg $ffmpeg
```

## 7. Execution results

- Exported `.local-render/database-index/database-index-captioned-1080p-review.mp4`. FFprobe confirmed H.264 `yuv420p`, 1080 × 1920, 30 fps, 2,700 frames, and 90.000000 seconds of video and 48 kHz AAC, both starting at zero.
- FFmpeg decoded the complete file without errors. The AAC stream hash matches the draft, Chromium verified all 30 captions, and the default draft caption export still produces 1,350 frames. Both existing tests passed.
- Inspected all six scenes at 360 × 640 simulated phone size. The SQL, routing keys, total, graph and captions were readable in the reviewed frames. The contact sheet is `production-phone-review.png`, and the separate closing frame is `production-phone-close.png` beside the cut.
- The production-size render uses the scratch voice and existing caption timing. Physical-phone playback, cleared narration, and publication approval remain pending.
- The daily branch start failed to fetch the remote, so this task remains uncommitted.
