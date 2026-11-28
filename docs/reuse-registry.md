# Reused source

## HyperFrames timeline ruler

The function getTimelineMajorTickInterval in editor/timeline-ruler.mjs is adapted from packages/studio/src/player/components/timelineRulerGeometry.ts in HyperFrames at commit ef916399c2a8572ea5670f032dbf76d37b34780c.

The adapted function uses JavaScript and removes TypeScript annotations, optional-value expressions made redundant by numeric validation, and ordinary comments. It retains the original tick-spacing choices and rounding to whole frames.

The source is licensed under Apache-2.0. The license is retained in [third_party/licenses/HyperFrames-LICENSE.txt](../third_party/licenses/HyperFrames-LICENSE.txt). The pinned repository has no root NOTICE file.

The Scene Manager's preview and timeline organization also references EditorShell.tsx, PreviewPane.tsx and TimelinePane.tsx from that commit. Video Studio supplies its own project state, scene selection, frame mapping, React components and styling.
