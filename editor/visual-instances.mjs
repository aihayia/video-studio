export function validateLegacyVisuals(visuals, scenes) {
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

export function sceneRanges(scenes) {
  let start = 0;
  return scenes.map((scene) => {
    const range = { start, end: start + scene.durationFrames };
    start = range.end;
    return range;
  });
}

export function validateTracks(tracks) {
  if (!Array.isArray(tracks) || !tracks.length) return 'At least one visual track is required.';
  const ids = new Set();
  for (const track of tracks) {
    if (!track || typeof track.id !== 'string' || !track.id || ids.has(track.id) ||
      typeof track.name !== 'string' || !track.name.trim() || track.kind !== 'visual') return 'Invalid or duplicate visual track.';
    if (['visible', 'locked', 'solo'].some((key) => track[key] !== undefined && typeof track[key] !== 'boolean')) return 'Invalid visual track visibility, lock or solo setting.';
    ids.add(track.id);
  }
  return '';
}

export function isVisualLocked(visual, tracks) {
  return !visual || visual.locked || Boolean(tracks.find(({ id }) => id === visual.trackId)?.locked);
}

export function visibleVisualTrackIds(tracks) {
  const hasSolo = tracks.some((track) => track.solo === true);
  return new Set(tracks.filter((track) => track.visible !== false && (!hasSolo || track.solo === true)).map(({ id }) => id));
}

export function reorderVisualTracks(tracks, id, direction) {
  const index = tracks.findIndex((track) => track.id === id);
  const delta = direction === 'up' ? 1 : direction === 'down' ? -1 : 0;
  const next = index + delta;
  if (index < 0 || !delta || next < 0 || next >= tracks.length) return tracks;
  const reordered = [...tracks];
  [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
  return reordered;
}

export function canDeleteEmptyTrack(tracks, visuals, id) {
  const track = tracks.find((item) => item.id === id);
  return Boolean(tracks.length > 1 && track && !track.locked && !visuals.some((visual) => visual.trackId === id));
}

export function nextVisualTrackName(tracks) {
  const names = new Set(tracks.map((track) => track.name));
  let index = tracks.length + 1;
  while (names.has('Visual ' + String(index).padStart(2, '0'))) index++;
  return 'Visual ' + String(index).padStart(2, '0');
}

export function sortVisualsByStack(visuals, tracks) {
  const order = new Map(tracks.map(({ id }, index) => [id, index]));
  return visuals.toSorted((a, b) => (order.get(a.trackId) ?? -1) - (order.get(b.trackId) ?? -1) || a.zIndex - b.zIndex);
}

export function validateVisuals(visuals, scenes, tracks) {
  const trackIssue = validateTracks(tracks);
  if (trackIssue) return trackIssue;
  const total = sceneRanges(scenes).at(-1)?.end;
  if (!Number.isSafeInteger(total) || total < 1) return 'Invalid project duration.';
  if (!Array.isArray(visuals)) return 'Visuals must be a list.';
  for (const visual of visuals) {
    if (!visual || typeof visual !== 'object' || 'sceneId' in visual || !tracks.some(({ id }) => id === visual.trackId)) return 'A visual references a missing track or uses obsolete scene ownership.';
    if (!Number.isSafeInteger(visual.sourceInFrame) || visual.sourceInFrame < 0) return 'Invalid visual source offset.';
  }
  // Reuse source/transform validation against one project-wide time range.
  return validateLegacyVisuals(visuals.map((visual) => ({ ...visual, sceneId: 'project' })),
    [{ id: 'project', durationFrames: total }]).replace('its scene', 'the project');
}

export function migrateSceneProject(project) {
  const visuals = project.visuals ?? [];
  const issue = validateLegacyVisuals(visuals, project.scenes);
  if (issue) throw new Error(issue);
  const ranges = sceneRanges(project.scenes);
  const ordered = visuals.toSorted((a, b) => a.zIndex - b.zIndex);
  const tracks = ordered.map((visual, index) => ({ id: 'visual-track-' + (index + 1), name: visual.name, kind: 'visual' }));
  if (!tracks.length) tracks.push({ id: 'visual-track-1', name: 'Visual 01', kind: 'visual' });
  const migrated = { ...project, schemaVersion: 3, tracks,
    scenes: project.scenes.map(({ visualIds, ...scene }) => scene),
    visuals: visuals.map(({ sceneId, ...visual }) => ({ ...visual,
      trackId: tracks[ordered.findIndex(({ id }) => id === visual.id)].id,
      startFrame: ranges[project.scenes.findIndex(({ id }) => id === sceneId)].start + visual.startFrame,
      sourceInFrame: 0,
    })),
  };
  const migrationIssue = validateVisuals(migrated.visuals, migrated.scenes, migrated.tracks);
  if (migrationIssue) throw new Error(migrationIssue);
  return migrated;
}

export function visualsInRange(visuals, start, end) {
  return visuals.filter((visual) => visual.startFrame < end && visual.startFrame + visual.durationFrames > start);
}

export function canSplitVisual(visual, frame) {
  return Boolean(visual && !visual.locked && Number.isSafeInteger(frame) &&
    visual.startFrame < frame && frame < visual.startFrame + visual.durationFrames &&
    Number.isSafeInteger(visual.sourceInFrame + frame - visual.startFrame));
}

export function splitVisual(visual, frame, rightId) {
  if (!canSplitVisual(visual, frame) || typeof rightId !== 'string' || !rightId || rightId === visual.id) return null;
  const leftDuration = frame - visual.startFrame;
  return [
    { ...visual, durationFrames: leftDuration },
    { ...visual, id: rightId, name: visual.name + ' (split)', startFrame: frame,
      durationFrames: visual.durationFrames - leftDuration, sourceInFrame: visual.sourceInFrame + leftDuration },
  ];
}
