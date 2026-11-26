# PH01-T06 — Build the hybrid render fixture

- **Phase** [PH01 — Foundation and hybrid render PoC](../README.md)
- **Approval** The user replied “ok” to the browser capture and frame sampling proposal.

The Manim adapter produces a transparent MOV, and the shared theme can be read from Python and JavaScript. This task combines a native animation with live SVG on one frame-indexed portrait timeline.

## 1. Goal and acceptance

- Produce a 12-second composition at the draft portrait profile, covering 180 frames at 15 fps.
- Show a moving Manim object through an external transform while the native animation continues. Place live SVG behind and in front of the native layer in visibly testable regions.
- Compare the same sampled frame after sequential playback, out-of-order seeks, and MP4 export.
- Edit the live SVG or an external transform and verify that composition changes while the native render artifact is reused.

## 2. Approach and integration points

Use a local Chromium browser for the first capture experiment. Chrome and Edge executables were found on this machine. Use the existing Manim adapter for the transparent MOV and FFmpeg to extract an alpha-preserving PNG sequence from it. The browser draws the selected image frame alongside live, frame-driven SVG. Use the same frame drawing code for interactive playback, direct seek, and export capture. FFmpeg encodes the captured composition to MP4.

Start with equal native and project frame rates, one source frame per project frame, and zero-based frame indices. Interpolate the external position linearly between keyframes. The fixture uses integer frame indices, and frame-rate conversion can be evaluated separately when the compositor supports it.

For this fixture, base native artifact reuse on the scene source and render inputs. Live SVG and external keyframes are applied at composition time. Compare capture timings and seek results before making a web renderer decision for production.

## 3. Execution steps

1. Author a native motion scene and a live SVG layer using the shared theme.
2. Render the native source and extract its transparent frames.
3. Build the composition page and frame capture runner, then encode its output.
4. Compare random seek, sequential playback, decoded export and artifact reuse. Record timings and verification limits.

## 4. Proposed files

- `fixtures/hybrid/` for the native scene, composition page, and live SVG source.
- A local runner and focused verification under `scripts/`.
- Generated frames and MP4 under `.local-render/`.

## 5. Exceptions

Wait for image and font readiness before capture. Compare browser renders directly and use a measured tolerance for the decoded MP4. Report font fallback and missing media as explicit fixture results.

## 6. Verification

Probe the MP4 for its resolution, frame rate and frame count. Sample early, middle, final and overlapping frames. Compare browser pixels for repeatability and decoded MP4 pixels within a documented tolerance. Repeat after each composition-only edit and check the native artifact identity and whether the adapter ran again.

From the repository root with the [local render toolchain](../toolchain-setup/plan.md) installed:

```powershell
npm install --prefix .local-render/browser --no-audit --no-fund --ignore-scripts playwright-core@1.65.1
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
$ffprobe = (Get-ChildItem .local-render/ffmpeg -Filter ffprobe.exe -Recurse).FullName
& ./.local-render/venv/Scripts/python.exe -B -m scripts.render_hybrid --chrome 'C:/Program Files/Google/Chrome/Application/chrome.exe' --ffmpeg $ffmpeg --ffprobe $ffprobe
```

## 7. Execution results

- `.local-render/hybrid/hybrid.mp4` contains 180 H.264 frames at 360 × 640 and 15 fps. FFprobe measured 12 seconds.
- Native pixels confirmed transparent and fully opaque areas and motion between adjacent frames. Browser pixels confirmed live SVG behind the native ring and in front of the marker.
- Timed playback, sequential capture, and out-of-order seeks had identical PNGs at frames 0, 29, 89, 120 and 179. Decoded MP4 mean absolute RGB error ranged from 1.1358 to 1.1439 per channel on a 0–255 scale, below the fixture threshold of 3.
- Changing the live SVG badge color and removing external travel each changed the captured pixels. Both checks reused the same native frames, and an additional cache lookup returned the same native movie hash and modification time without invoking Manim.
- Chrome 158.0.8127.37 captured all 180 frames in 5.51 seconds. FFmpeg encoding took 0.22 seconds. Native render plus PNG extraction took 1.64 seconds on a cold cache and about 0.003 seconds on a warm lookup. Both existing Python tests passed.
- Use Chromium capture for the local pilot. Inter was unavailable to Chrome during the test, so the capture used the configured sans-serif fallback. Measurements cover the draft portrait profile at equal frame rates. Production resolution, mixed frame rates and Remotion were outside this experiment.
- The task remains uncommitted because the existing working-tree changes prevented the daily branch switch.
