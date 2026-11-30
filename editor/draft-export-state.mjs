export const draftFps = 15;

export function sceneFrameCount(scene) {
  return Math.ceil(Math.max(scene.seconds, scene.take?.seconds ?? 0) * draftFps);
}

export function currentScenePreview(scene) {
  return Boolean(scene.preview && scene.visuals &&
    scene.preview.sourceRevision === scene.visuals.revision &&
    scene.preview.frames === sceneFrameCount(scene) &&
    scene.preview.fps === draftFps &&
    scene.preview.narrationUrl === (scene.take?.url ?? null));
}

export function sceneDurationMs(scene) {
  return Math.floor(sceneFrameCount(scene) * 1000 / draftFps);
}

export function captionIssue(scene, cues) {
  if (!Array.isArray(cues)) return 'Caption cues must be a list.';
  let previousEnd = 0;
  const duration = sceneDurationMs(scene);
  for (const [index, cue] of cues.entries()) {
    const label = `Cue ${index + 1}`;
    const { start_ms: start, end_ms: end, text } = cue ?? {};
    if (typeof text !== 'string' || !text.trim() || text.includes('\0')) return `${label} needs caption text.`;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
      return `${label} needs increasing, nonnegative times in whole milliseconds.`;
    }
    if (start < previousEnd) return `${label} overlaps the preceding cue or is out of order.`;
    if (end > duration) return `${label} ends after the scene (${duration} ms).`;
    previousEnd = end;
  }
  return '';
}

export function draftExportIssues(draft) {
  if (!draft.approvedScript || !draft.scenes.length) return ['Approve a script and generate scenes first.'];
  return draft.scenes.flatMap((scene, index) => {
    const missing = [];
    if (!scene.take) missing.push('narration');
    if (!currentScenePreview(scene)) missing.push('a current visual preview');
    const issues = missing.length ? [`Scene ${index + 1} needs ${missing.join(' and ')}.`] : [];
    const captions = captionIssue(scene, scene.captions ?? []);
    if (captions) issues.push(`Scene ${index + 1} captions: ${captions}`);
    return issues;
  });
}
