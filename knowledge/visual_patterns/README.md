# Visual explanation patterns

These patterns come from the [Database Index pilot storyboard](../../docs/planning/tasks/ph02/storyboard/plan.md) and its [Manim implementation](../../fixtures/database-index/native.py). The example times are in `database-index-synthetic-1080p-review.mp4`. The paired preview sheet is generated at `.local-render/database-index/visual-patterns-preview.png`.

## 1. Reveal one item within a set

Use this when the audience needs to follow one item through a larger system. Establish the set, then change the target's color and size while keeping its neighbors in place. Attach a stable label to the target before the next scene.

**Pilot example** At 1.8 s the grid establishes the dataset. At 3.4 s the enlarged teal dot and the label `42` identify the target. **Review** Check that the target can be located without relying on color alone. Source method `hook`.

## 2. Move a cursor and preserve matches

Use this to explain an exhaustive pass. Move one cursor through the actual iteration order. Give a matched item a persistent marker so the cursor can continue while the viewer remembers what it found.

**Pilot example** At 13.5 s the cursor is on `42`. At 16.2 s the cursor has moved, and row `42` still has its match styling. **Review** The item order matches the data, and the cursor continues when the query can have additional matches. Source method `table_scan`.

## 3. Copy values into a new representation

Use this when the same values are organized differently in two structures. Keep the original visible, copy its values, and group them in the new structure. Distinguish the two representations with placement and labels.

**Pilot example** At 20.1 s the order numbers appear in table order. At 34.5 s the same values appear in sorted leaf pages above it. **Review** Every displayed key is accounted for and the original order remains intact. Source method `ordered_keys`.

## 4. Trace a selected route to its result

Use this to show how an algorithm chooses a branch and then retrieves a result. Keep sibling routes visible, highlight the chosen path, and draw the handoff from the chosen entry to its destination.

**Pilot example** At 44 s the full tree is visible. At 55 s the middle route, key `42`, and arrow connect the index to the table result `84.00`. **Review** Check the branch rule, endpoint, and result against the example data. Source method `index_lookup`.

## 5. Build a schematic comparison in stages

Use this to compare how two workloads grow. Show one series at a time on shared axes. Label the quantity being compared and present the most important limit of the model after both series are visible.

**Pilot example** At 68 s the scan line is visible. At 82 s the logarithmic tree descent and the planner caveat complete the comparison. **Review** The graphic names its axes and uses a schematic scale, so measured latency is not implied. Source method `cost`.
