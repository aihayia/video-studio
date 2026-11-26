# PH01-T02 — Set up and smoke-test the render toolchain

The [toolchain audit](../toolchain-audit/plan.md) found no usable local renderer in the current shell. The user asked to continue, so this task sets up the tools under the workspace and exercises them with a small render.

## 1. Goal and acceptance

Run Python and Manim, render a short scene, and verify that FFmpeg can decode the result and FFprobe can identify the video stream.

## 2. Approach

Use uv to manage a workspace-local Python and Manim environment. Keep the downloaded binaries, cache and generated media under `.local-render/`. Use the Windows build linked by FFmpeg for the standalone media tools. [uv installation](https://docs.astral.sh/uv/getting-started/installation/) · [Manim installation](https://docs.manim.community/en/stable/installation/windows.html) · [FFmpeg downloads](https://www.ffmpeg.org/download.html)

## 3. Execution steps

1. Install uv, Python and Manim locally.
2. Extract FFmpeg and FFprobe locally.
3. Render a Manim scene, inspect the stream and decode the video.

## 4. Files

The phase index and this plan record status. `.gitignore` excludes `.local-render/` because it contains installed tools and generated media.

## 5. Exceptions

If dependency network access fails, record which command failed and retry through the sandbox approval mechanism.

## 6. Verification

The local smoke scene at `.local-render/toolchain_smoke.py` animates a circle for one second using Cairo. From the repository root, rerun it with:

```powershell
& ./.local-render/venv/Scripts/python.exe -m manim render --renderer cairo --resolution 270,480 --fps 24 --media_dir .local-render/media --disable_caching .local-render/toolchain_smoke.py ToolchainSmoke
```

Expect one video stream at 270 × 480 with 24 frames at 24 fps. FFmpeg should decode the full clip without errors.

```powershell
$ffprobe = (Get-ChildItem .local-render/ffmpeg -Filter ffprobe.exe -Recurse).FullName
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
$clip = '.local-render/media/videos/toolchain_smoke/480p24/ToolchainSmoke.mp4'
& $ffprobe -v error -count_frames -show_entries stream=width,height,avg_frame_rate,nb_read_frames,codec_name,pix_fmt -of json $clip
& $ffmpeg -v error -xerror -i $clip -f null NUL
```

Repeat the render with `--transparent` and probe and decode the resulting `.mov` using the same commands.

## 7. Execution results

- uv 0.13.10 installed CPython 3.12.16 and Manim Community 0.22.1 in `.local-render/`.
- Manim rendered `ToolchainSmoke.mp4`. PyAV decoded it and reported 270 × 480, 24 fps, and 24 frames. Manim emitted Python syntax warnings from its `pydub` dependency and exited successfully.
- FFmpeg and FFprobe 9.1 decoded and inspected the MP4 (H.264, `yuv420p`) and MOV (QuickTime Animation, `argb`). Each had exactly one 270 × 480 video stream with 24 frames at 24 fps.
- PyAV decoded the transparent MOV and found alpha values of 0 and 255 in the final frame. At this resolution the default thin stroke had a maximum alpha of 199, so the smoke scene uses a wider stroke to exercise fully opaque pixels.
- The daily branch script refused to switch with the existing untracked roadmap and audit files. Its pre-commit check returned `WRONG_DAILY_BRANCH`, so the changes remain uncommitted.
