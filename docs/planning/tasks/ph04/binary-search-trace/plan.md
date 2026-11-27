# PH04-T01 — Extract the binary-search trace

- **Phase** [PH04 — Reusable components](../README.md)

The [binary-search example](../../ph03/workflow-example/plan.md) uses three manually authored probes. Move the lower-bound steps into a pure Python component and have the scene read them.

## 1. Goal and acceptance

Compute the insertion point and membership for sorted integer keys. Record the midpoint and resulting half-open interval at each probe. Verify duplicate, absent, empty, and boundary cases independently of the animation. The existing scene should retain its verified trace and duration.

## 2. Approach and integration points

Implement the lower-bound rule the example already presents in `src/components/`. Keep Manim and presentation text in the fixture. Test the computed insertion point against Python's `bisect_left`.

## 3. Execution steps

1. Add failing behavior tests for sorted data.
2. Implement the trace and replace the scene's authored probe indices and bounds.
3. Run the tests and compare the rendered artifact with the PH03 output.

## 4. Files

- `src/components/binary_search.py` holds search state and result.
- `fixtures/binary-search/native.py` consumes the trace.
- `tests/test_binary_search.py` checks the search without a rendering dependency.

## 5. Exceptions

Sorted input is the caller's precondition. The insertion point may be zero or the sequence length. Membership uses a bounds check followed by equality.

## 6. Verification

Run unittest discovery and rerender the example through the Manim registry. Compare the frame output and probe the duration and frame count.

## 7. Execution results

- The new tests initially failed because the component was absent. All four repository tests passed after implementation. The lower-bound suite compares 1,764 sorted-input and target combinations against `bisect_left` and an independent membership check.
- The Manim adapter rerendered the 16-second draft using computed probes. All 240 decoded RGB frames match the previous artifact exactly.
- A separate scene and landscape layout remain for the next task. The daily branch script refused to switch with existing working-tree changes, so these changes are uncommitted.
