# PH01-T04 — Add the Manim adapter and engine registry

- **Phase** [PH01 — Foundation and hybrid render PoC](../README.md)
- **Approval** The user replied “continue” to the request to approve the proposed contract.

Manim currently runs as a direct CLI command. This task gives the compositor a Python entry point that accepts a native scene and a render profile and returns a verified artifact path or useful diagnostics.

## 1. Goal and acceptance

- Resolve `manim` from the static registry and report an unknown or unavailable engine explicitly.
- Render a native Manim scene using the selected profile and return the output path, measured dimensions, frame rate and duration.
- Report an invalid scene or failed render with diagnostics so the caller can surface the failure.
- Record the web layer as planned until a live runtime is implemented.

## 2. Approach and integration points

Use the Python `EngineAdapter` protocol in design §2.2 with `capabilities`, `validate`, and `render`. Define a PoC job around the scene file, scene class, profile ID, output directory, and transparency setting. The Manim adapter will invoke its CLI with the selected profile and inspect the artifact with FFprobe. Keep cache keys, manifests, and the larger timeline contract for the PoC work that needs them.

## 3. Execution steps

1. Define the job, result and adapter protocol.
2. Add the registry configuration and Manim implementation.
3. Verify registry lookup, a real render, and invalid or unavailable inputs.

## 4. Proposed files

- `configs/engine_registry.toml` declares the known engines. TOML follows the render profiles and uses Python's standard library.
- `src/engines/contracts.py`, `src/engines/registry.py`, and `src/engines/manim/adapter.py` provide the entry point and implementation.
- A focused test exercises the registry and adapter through the Python interface.

## 5. Exceptions

The registry reports unavailable engines without selecting a fallback. A render failure returns diagnostics and no usable artifact path.

## 6. Verification

Render the smoke scene through registry lookup and compare the result to FFprobe output. Exercise unknown engine and profile IDs, a missing scene file, and a Manim process failure.

```powershell
$env:VIDEO_STUDIO_FFPROBE = (Get-ChildItem .local-render/ffmpeg -Filter ffprobe.exe -Recurse).FullName
& ./.local-render/venv/Scripts/python.exe -B -m unittest discover -s tests -v
```

## 7. Execution results

- The registry resolves Manim with its installed version, Cairo capabilities, available profiles, and FFprobe. It reports unavailable tools and the planned web engine explicitly.
- The adapter renders into a temporary directory, inspects the first video stream with FFprobe, and publishes the artifact after the stream matches the requested profile.
- Two `unittest` cases passed using Manim 0.22.1 and FFprobe 9.1. The integration case verified a transparent MOV at 360 × 640, 15 fps, and one second, plus diagnostics for invalid inputs and preservation of an existing artifact after a failed render.
- The daily branch script refused to switch with existing working-tree changes. The task changes remain uncommitted.
