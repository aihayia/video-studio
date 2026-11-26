# PH01-T03 — Define and verify render profiles

- **Phase** [PH01 — Foundation and hybrid render PoC](../README.md)
- **Authorization** The user asked to continue after the toolchain smoke test.

The smoke render used explicit dimensions and frame rate. This task records the five presets specified in [design §10.1](../../../../../AI_PROGRAMMING_EXPLAINER_PLAN_v1.4.md#101-render-profiles) in one configuration file and uses one preset for a Manim render.

## 1. Goal and acceptance

The configuration contains the five named presets and matches the design's resolution and frame rate for each. A one-second Manim render using the draft portrait preset produces a 360 × 640 clip with 15 frames at 15 fps.

## 2. Approach and integration points

Create a TOML configuration under `configs/render_profiles/`, the directory designated by the design. Python 3.12 reads it with `tomllib`, so the profile check needs no additional dependency. The profile data is available for the future adapter to consume.

## 3. Execution steps

1. Transcribe the preset values from the design.
2. Parse the configuration and compare every entry with the design table.
3. Use `draft_portrait` to render the local smoke scene and verify its output with FFprobe.

## 4. Files

- `configs/render_profiles/defaults.toml` holds the presets.
- The phase index and this plan record the outcome.

## 5. Exceptions

Landscape production uses 60 fps by default. The design also permits 30 fps when the extra frames offer little benefit. A per-job override belongs with the render job interface.

## 6. Verification

Parse all five mappings and compare their IDs and numeric values to the design table. Pass the draft portrait values to the existing smoke scene, then inspect the single video stream and count decoded frames.

## 7. Execution results

- Python parsed the TOML and all five presets matched §10.1 exactly.
- Manim rendered the smoke scene using `draft_portrait` values read from the file. FFprobe found one 360 × 640 stream with 15 frames at 15 fps.
- The daily branch script refused to switch with the existing working-tree changes, so the task files remain uncommitted.
