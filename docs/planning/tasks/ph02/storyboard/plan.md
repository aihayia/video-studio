# PH02-T01 — Database Index concept and storyboard

- **Phase** [PH02 — Database Index pilot](../README.md)
- **Review** The user replied “ok next” to the storyboard and English narration review.

**Working title** How a Database Index Finds a Row

**Audience and format** Beginning programmers, 90 seconds in 9:16 portrait. The draft uses English narration. The viewer follows a single query through a table scan and an ordinary index scan, then sees what the faster lookup costs.

## 1. Goal and acceptance

- The same query and highlighted result carry through both lookup methods.
- The B-tree clearly distinguishes internal routing keys, leaf entries, and table rows.
- Six contiguous scenes span 0–90 seconds. Each has a visual action synchronized to a phrase in the draft narration.
- The cost visual is labeled as a simplified model. The script explains when a sequential scan can still be useful and why indexes have a write cost.

## 2. Concept and technical model

Use the toy table `orders` with `order_no` in physical display order `73, 12, 42, 81, 18, 55, 37, 65, 29`. Show `SELECT total FROM orders WHERE order_no = 42;`. The `42` row has a `total` of `84.00`. The example contains one match, and `order_no` is indexed separately from `total`.

The diagram represents a simplified PostgreSQL B-tree with root separators `37` and `65`. Using the displayed intervals `<37`, `37–64`, and `≥65`, the leaves contain `[12, 18, 29]`, `[37, 42, 55]`, and `[65, 73, 81]`. Follow the middle branch and the leaf's row reference back to the `orders` table to read `total`. This models an ordinary lookup where the requested column is outside the index. [PostgreSQL B-tree index types](https://www.postgresql.org/docs/17/indexes-types.html) · [PostgreSQL index-only scans and covering indexes](https://www.postgresql.org/docs/current/indexes-index-only-scans.html)

## 3. Storyboard and draft narration

| Scene | Time | Draft narration | Visual action |
|---|---|---|---|
| 01 · Hook | 0–5 s | How does a database find one order among millions? | Bring order `42` into focus over a dense abstract grid. Replace the grid with the labeled sample table at the cut. |
| 02 · Table scan | 5–20 s | Say we want the total for order forty-two. A sequential scan reads through the table and checks each row. It finds our order here, then keeps going to check for other matches. | Pin the query at the top. Move a scan cursor through the displayed rows in order. Mark row three as a match, continue through row nine, and reveal `84.00`. |
| 03 · Ordered keys | 20–40 s | A B-tree index stores ordered keys separately from these rows. Think of it as a tree of pages. The keys at the top tell us which page to try next. At the leaves, the entries point back to rows in the table. | Keep the table's row order fixed. Copy the index keys out of it, sort the copies, and group them into three leaf pages. Draw the root and show each child interval. Keep the table visible below only once the tree is assembled. |
| 04 · Index lookup | 40–65 s | Start at the root. Forty-two is between thirty-seven and sixty-five, so follow the middle branch. In that leaf, find forty-two and follow its row reference back to the table. That's where we read the total. The other branches can stay untouched for this lookup. | Highlight the middle link on “middle branch.” Mark `42` in the middle leaf, then animate its row reference to the same result as scene 02. Dim the other branches while retaining their outlines and labels. |
| 05 · Cost | 65–85 s | As a table grows, a full scan has more rows to check. For a single key, a B-tree typically adds levels much more slowly. This sketch shows growth. If a query returns many rows, the database may still choose a sequential scan. | Transition from the path to a graph labeled `Simplified growth`. Draw `scan work · O(n)` and `tree descent · O(log n)` against `Number of rows`. Use a conceptual vertical axis labeled `Work` with no wall-clock values. End with a brief `Many matches → scan may win` callout. |
| 06 · Trade-off | 85–90 s | Faster lookups can cost storage and extra work on writes. | Hold `Faster lookups` above `Storage + write work`. End on the balanced comparison. |

## 4. Files and production handoff

This plan holds the concept, narration, and timed storyboard. The [phase index](../README.md) tracks production. Once the storyboard is approved, measure the actual narration and use it to drive scene boundaries. Use Manim for table and tree motion and the PH01 Chromium path for live text and captions.

## 5. Exceptions and review points

- The nine-row sample illustrates access paths. PostgreSQL can choose a sequential scan for a small table or a query that returns many matches. A real plan can be inspected with `EXPLAIN`. [PostgreSQL EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)
- The graph compares linear row checks with logarithmic tree descent for a selective lookup. Page reads, rows returned, cache behavior, and planner estimates affect real execution. [PostgreSQL EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)
- Use brief labels and three-digit-or-shorter keys in the tree. Preserve `42` and the same result label across the cut. The next visual review will check the code line, labels, and captions on a phone-sized preview.

## 6. Verification

Check the time windows form one contiguous 90-second sequence. Sort the sample keys independently, distribute them by the displayed separators, and trace the target to its original table row. Review the lookup, planner caveat, and modeled cost against the cited documentation. Narration timing, font availability, and phone legibility require an animatic or render.

## 7. Execution results

- Checked all six time windows. They cover 0–90 seconds without gaps or overlaps and contain 179 words of draft narration.
- Recomputed the leaf groups from the displayed rows and separators. Order `42` is the only match and routes through the middle leaf to the third displayed table row.
- Reviewed the access paths and planner caveat against the cited PostgreSQL documentation. Scratch timing was verified in the [narration task](../narration/plan.md). Final audio rights, typography, phone legibility, and the final export remain pending.
- The draft remains uncommitted because the daily branch script refused to switch with existing working-tree changes.
