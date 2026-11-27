# PH03-T03 — Exercise the workflow on binary search

- **Phase** [PH03 — Production skills and patterns](../README.md)

This example exercises the [production skill](../../../../../skills/programming-explainer-production/SKILL.md) on a new topic. A silent 16-second portrait scene shows how binary search finds the first occurrence of a duplicated value.

## 1. Goal and acceptance

Verify a binary-search trace against an independent implementation. Show the active interval at each probe, explain why the first equal value remains a candidate, and render a readable draft using the existing Manim adapter.

## 2. Technical model

Find the first `42` in the sorted list `3, 8, 12, 19, 24, 42, 42, 58`. Use half-open index intervals `[lo, hi)`. If the midpoint value is less than the target, advance `lo` past it. Otherwise move `hi` to the midpoint, so the midpoint remains a candidate for the first match at the final boundary. When the bounds meet, check whether that position actually contains the target. The insertion point alone cannot establish membership. [Python 3.12 `bisect_left` documentation](https://docs.python.org/3.12/library/bisect.html#bisect.bisect_left)

## 3. Storyboard

| Time | Explanation | Visual action |
|---|---|---|
| 0–4 s | Find the first `42`. Binary search starts with a sorted list. | Hold the target and index labels above an eight-cell row. Show `[0, 8)`. |
| 4–8 s | At index `4`, `24 < 42`. Search farther right. | Highlight `24`, dim positions `0–4`, and show `[5, 8)`. |
| 8–12 s | At index `6`, the key is `42`. An earlier equal value may exist. | Highlight the second `42`, dim the excluded positions, and show `[5, 6)`. The right bound remains visible in the interval label. |
| 12–16 s | At index `5`, the key is `42`. The bounds meet at `5`. | Highlight the first `42`, show `[5, 5)`, then confirm the equality check and result `index 5`. |

## 4. Files and integration

The scene lives in `fixtures/binary-search/native.py`. It uses the shared theme and the draft portrait profile through the Manim registry. The output is generated under `.local-render/binary-search/`.

## 5. Exceptions

The example assumes sorted input and illustrates a successful lookup with duplicates. An absent value can still have a valid insertion point. Audio, separate captions, and publication review are outside this short workflow exercise.

## 6. Verification

Compute the three probe indices and resulting intervals separately, check the result with `bisect_left`, then inspect a decoded frame from each storyboard beat. Probe the output dimensions, frame rate, count, and duration.

## 7. Execution results

- An independent trace yielded probes `4`, `6`, and `5`, then converged at `5`. Python's `bisect_left` returned `5`, and the equality check confirmed that the value there is `42`.
- The Manim registry rendered `.local-render/binary-search/BinarySearch.mp4` at 360 × 640 and 15 fps. FFprobe counted 240 frames over exactly 16 seconds, and FFmpeg decoded the full export without errors.
- Inspected decoded frames at 1, 7, 11, and 15 seconds in `binary-search-review.png`. They show the initial interval, the two reductions and the confirmed result. Both existing Python tests passed.
- The daily branch script refused to switch with existing changes, so the task is uncommitted.
