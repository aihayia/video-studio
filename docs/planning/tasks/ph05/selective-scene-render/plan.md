# PH05-T16 — Render one scene from a draft

- **Phase** [PH05 — Production CLI and local editor](../README.md)
- **Approval** Confirmed in chat.

The intake CLI creates a storyboard with scene IDs. The current render commands target specific fixtures. Add a CLI command that renders one scene from any valid draft so its animation can be reviewed before the full video is assembled.

## 1. Outcome and acceptance criteria

- Select a scene by its storyboard ID and provide a trusted local Manim source file and class.
- Render that class with an existing portrait profile and save an MP4 under the selected scene ID. Leave other scenes' output files untouched.
- Report the output path, frame rate, dimensions, and actual duration. The storyboard's estimated duration remains a review value.
- Reject an unknown scene, invalid profile, or failed render with an actionable error. A failed rerender leaves the previous successful artifact available.

## 2. Proposed behavior and integration

Add a local `scripts.render_draft_scene` command. Reuse the intake validator to resolve the requested scene and the existing Manim registry and `RenderJob` contract to render it. The caller explicitly selects the Python file and class on each run. The CLI executes that local source with the same trust model as the existing local fixture commands.

Use the draft portrait profile by default, with the existing preview and production portrait profiles as options. Stage the adapter output in the scene artifact directory and atomically replace the selected scene's MP4 after a successful render. Renderable scene IDs use 1–120 ASCII letters, digits, underscores, or hyphens, start with a letter or digit, and differ from other IDs by more than case. Store each profile's result at `renders/<profile>/scene-<id>.mp4`.

## 3. Execution steps

1. Add CLI tests for scene selection, unrelated artifacts, bad inputs, and preservation of a successful render.
2. Add the command using the existing validator and adapter.
3. Render a scene from a two-scene draft and inspect its MP4 with FFprobe.

## 4. Expected files

| Path | Change | Purpose |
|---|---|---|
| `scripts/render_draft_scene.py` | Proposed new file | Select and render a named draft scene |
| `scripts/script_intake.py` | Modify if needed | Share saved-draft validation with both entry points |
| `tests/test_render_draft_scene.py` | Proposed new file | Verify selection, diagnostics, and artifact publication |
| `docs/planning/tasks/ph05/README.md` | Modify | Document the verified command |

## 5. Boundary cases

| Situation | Expected behavior |
|---|---|
| Unknown or path-unsafe scene ID | Reject before starting Manim |
| Missing source or unavailable render toolchain | Identify the failing prerequisite |
| Render fails or produces invalid media | Retain the last successful scene artifact |

## 6. Verification scenarios

1. Render one scene in a two-scene draft. Confirm the other scene's artifact bytes are unchanged.
2. Probe the output dimensions, frame rate, and duration. Compare the values with the CLI report.
3. Rerender with invalid source and verify the previous MP4 remains readable.

## 7. Execution results

The CLI uses the existing storyboard validator and Manim adapter. In a two-scene test draft, FFprobe verified that the selected output was 360 × 640 at 15 fps and contained 15 frames over one second. The other scene's artifact kept its original bytes. A failed render preserved the successful MP4, and invalid scene IDs and profiles were rejected before creating render output.

All 18 Python tests passed with local Manim and FFprobe.
