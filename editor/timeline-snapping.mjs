export const TIMELINE_SNAP_PX = 8;
const priority = { playhead: 0, 'clip-edge': 1, scene: 2, project: 3 };

export function collectTimelineSnapTargets({ visuals, ranges, playhead, total, excludeId }) {
  const byFrame = new Map();
  const add = (frame, type) => {
    if (!Number.isSafeInteger(frame) || frame < 0 || frame > total) return;
    const current = byFrame.get(frame);
    if (!current || priority[type] < priority[current.type]) byFrame.set(frame, { frame, type });
  };
  add(0, 'project'); add(total, 'project');
  for (const range of ranges) { add(range.start, 'scene'); add(range.end, 'scene'); }
  for (const visual of visuals) {
    if (visual.id === excludeId) continue;
    add(visual.startFrame, 'clip-edge'); add(visual.startFrame + visual.durationFrames, 'clip-edge');
  }
  add(playhead, 'playhead');
  return [...byFrame.values()].sort((a, b) => a.frame - b.frame);
}

export function snapClipToTargets(patch, mode, targets, pixelsPerFrame, total) {
  const end = patch.startFrame + patch.durationFrames;
  const rounded = { startFrame: Math.round(patch.startFrame),
    durationFrames: mode === 'start' ? Math.round(end) - Math.round(patch.startFrame) : Math.round(patch.durationFrames) };
  let best = null;
  if (!(pixelsPerFrame > 0) || !Number.isFinite(pixelsPerFrame)) return { patch: rounded, target: null };
  const edges = mode === 'move' ? [patch.startFrame, end] : [mode === 'start' ? patch.startFrame : end];
  for (const edge of edges) {
    for (const target of targets) {
      const distance = Math.abs(target.frame - edge) * pixelsPerFrame;
      if (distance >= TIMELINE_SNAP_PX) continue;
      const candidate = mode === 'move' ? { startFrame: target.frame - (edge === end ? patch.durationFrames : 0), durationFrames: patch.durationFrames }
        : mode === 'start' ? { startFrame: target.frame, durationFrames: Math.round(end) - target.frame }
          : { startFrame: patch.startFrame, durationFrames: target.frame - patch.startFrame };
      if (candidate.startFrame < 0 || candidate.durationFrames < 1 || candidate.startFrame + candidate.durationFrames > total) continue;
      if (!best || distance < best.distance || (distance === best.distance &&
        (priority[target.type] < priority[best.target.type] ||
          (priority[target.type] === priority[best.target.type] && target.frame < best.target.frame)))) best = { patch: candidate, target, distance };
    }
  }
  return best ? { patch: { startFrame: Math.round(best.patch.startFrame), durationFrames: Math.round(best.patch.durationFrames) }, target: best.target }
    : { patch: rounded, target: null };
}
