# PH04-T02 — Reuse the search trace across two layouts

- **Phase** [PH04 — Reusable components](../README.md)

The binary-search component drives a successful lookup. Reuse it in a second scene that distinguishes a valid insertion point from a matching key.

## 1. Goal and acceptance

Show that searching for `30` in the existing list reports absence and insertion index `5`. Produce readable portrait and landscape versions with the same three probes and timing. Preserve the original portrait example.

## 2. Approach and integration points

Reuse the existing Manim scene implementation with a second target and pick positions from the active render profile. Stack the state beneath the array in portrait. Place the state beside the array in landscape. Mark the gap where `30` could be inserted.

## 3. Execution steps

1. Add the absent-target scene and aspect-ratio-specific positions.
2. Render both profiles through the registry and verify the state and timing.
3. Rerender and compare the original portrait scene.

## 4. Files

Update `fixtures/binary-search/native.py`. Both exports and frame comparisons are generated under `.local-render/binary-search/`.

## 5. Exceptions

An insertion point is a gap between values or at either end. This scene exercises an interior gap after `24` and before the first `42`.

## 6. Verification

Check the trace against `bisect_left`. Inspect decoded frames showing both layouts, the original array, the final interval, and the marked gap, and compare the original portrait frames by hash.

## 7. Execution results

- The second scene reuses the trace and probes indices `4`, `6`, and `5`. The result agrees with `bisect_left`: `30` is absent and can be inserted at index `5` between `24` and `42`.
- Both 16-second exports decoded in full. Portrait is 360 × 640 at 15 fps with 240 frames. Landscape is 854 × 480 at 30 fps with 480 frames.
- The inspected final frames show both neighbors of the marked gap and the absence result. The side-by-side sample is `.local-render/binary-search/search-layouts-review.png`.
- All 240 decoded frames of the original successful portrait scene match the previous export. All four tests passed. Changes remain uncommitted because pre-existing working-tree changes blocked the daily branch switch.
