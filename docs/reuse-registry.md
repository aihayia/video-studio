# Reused source

## HyperFrames timeline ruler

The function getTimelineMajorTickInterval in editor/timeline-ruler.mjs is adapted from packages/studio/src/player/components/timelineRulerGeometry.ts in HyperFrames at commit ef916399c2a8572ea5670f032dbf76d37b34780c.

The adapted function uses JavaScript and removes TypeScript annotations, optional-value expressions made redundant by numeric validation, and ordinary comments. It retains the original tick-spacing choices and rounding to whole frames.

The source is licensed under Apache-2.0. The license is retained in [third_party/licenses/HyperFrames-LICENSE.txt](../third_party/licenses/HyperFrames-LICENSE.txt). The pinned repository has no root NOTICE file.

The Scene Manager's preview and timeline organization also references EditorShell.tsx, PreviewPane.tsx and TimelinePane.tsx from that commit. Video Studio supplies its own project state, scene selection, frame mapping, React components and styling.

## HyperFrames timeline snapping

`editor/timeline-snapping.mjs` adapts target collection and nearest-edge selection from `packages/studio/src/player/components/timelineSnapping.ts` at HyperFrames commit `ef916399c2a8572ea5670f032dbf76d37b34780c`. It retains the eight-pixel radius, exclusion of the edited clip, target deduplication and nearest-start/end movement approach. The implementation uses integer project frames, adds scene/project endpoints, omits beat/grid targets, ranks ties across both edges, rejects invalid intervals before selecting a target, and quantizes raw pointer positions after snapping. Video Studio supplies its own pointer integration, guide, Alt bypass and behavioral tests. Apache-2.0 license retention and NOTICE status are the same as above.
