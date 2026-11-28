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

export function draftExportIssues(draft) {
  if (!draft.approvedScript || !draft.scenes.length) return ['Approve a script and generate scenes first.'];
  return draft.scenes.flatMap((scene, index) => {
    const missing = [];
    if (!scene.take) missing.push('narration');
    if (!currentScenePreview(scene)) missing.push('a current visual preview');
    return missing.length ? [`Scene ${index + 1} needs ${missing.join(' and ')}.`] : [];
  });
}
