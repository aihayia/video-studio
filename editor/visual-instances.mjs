export function validateVisuals(visuals, scenes) {
  if (!Array.isArray(visuals)) return 'Visuals must be a list.';
  const ids = new Set();
  const sceneMap = new Map(scenes.map((scene) => [scene.id, scene]));
  for (const visual of visuals) {
    if (!visual || typeof visual.id !== 'string' || !visual.id || ids.has(visual.id)) return 'Visual IDs must be unique.';
    ids.add(visual.id);
    const scene = sceneMap.get(visual.sceneId);
    if (!scene) return 'A visual references a missing scene.';
    if (typeof visual.name !== 'string' || !visual.name.trim() || typeof visual.source !== 'string' ||
        visual.source.length > 16000 || visual.engine !== 'web' || visual.mode !== 'live') return 'Invalid visual source or engine.';
    if (!Number.isInteger(visual.startFrame) || !Number.isInteger(visual.durationFrames) ||
        visual.startFrame < 0 || visual.durationFrames < 1 ||
        visual.startFrame + visual.durationFrames > scene.durationFrames) return 'Visual timing must fit its scene.';
    if (['x', 'y', 'width', 'height', 'scale', 'rotation', 'opacity', 'zIndex']
      .some((name) => !Number.isFinite(visual[name])) || visual.width <= 0 || visual.height <= 0 ||
        visual.scale <= 0 || visual.opacity < 0 || visual.opacity > 1 || !Number.isInteger(visual.zIndex)) {
      return 'Invalid visual transform.';
    }
    if (typeof visual.visible !== 'boolean' || typeof visual.locked !== 'boolean') return 'Invalid layer visibility or lock.';
  }
  return '';
}
