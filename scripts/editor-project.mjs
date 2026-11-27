import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { normalizeKeyframes } from '../editor/framing.mjs';

const hookIdPattern = /^[a-f0-9]{32}$/;

export class ProjectError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function snapshot(project, source) {
  return { project, source, revision: createHash('sha256').update(source).digest('hex') };
}

function validTrim(scene, first, last) {
  return Number.isInteger(first) && Number.isInteger(last) &&
    scene.startFrame <= first && first < last && last <= scene.endFrame;
}

function validateSubtitles(subtitles, previous, durationMs) {
  if (!Array.isArray(subtitles) || subtitles.length !== previous.length) {
    throw new ProjectError(400, 'Keep the existing subtitle cues');
  }
  let previousEnd = 0;
  return subtitles.map((cue, index) => {
    if (!cue || cue.id !== previous[index].id || typeof cue.text !== 'string' ||
        !cue.text.trim() || cue.text.length > 1000) {
      throw new ProjectError(400, `Subtitle ${index + 1} needs valid text and its original ID`);
    }
    const { id, text, startMs, endMs } = cue;
    if (!Number.isInteger(startMs) || !Number.isInteger(endMs) ||
        startMs < previousEnd || endMs <= startMs || endMs > durationMs) {
      throw new ProjectError(400, `Subtitle ${index + 1} has an invalid or overlapping time range`);
    }
    previousEnd = endMs;
    return { id, startMs, endMs, text };
  });
}

export function createProjectStore(directory) {
  const file = join(directory, 'editor_project.json');
  let pending = Promise.resolve();

  function serialize(operation) {
    const next = pending.then(operation);
    pending = next.catch(() => {});
    return next;
  }

  async function write(project) {
    await mkdir(directory, { recursive: true });
    const temporary = join(directory, `.project-${randomUUID()}.tmp`);
    const source = JSON.stringify(project, null, 2) + '\n';
    try {
      await writeFile(temporary, source, { flag: 'wx' });
      await rename(temporary, file);
    } finally {
      await rm(temporary, { force: true });
    }
    return snapshot(project, source);
  }

  async function read(seed) {
    const source = await readFile(file, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (source === null) return seed ? write(seed) : null;
    let project;
    try {
      project = JSON.parse(source);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new ProjectError(422, 'editor_project.json contains invalid JSON');
    }
    if (project?.schemaVersion !== 1 || project.projectId !== 'database-index' ||
        project.profileId !== 'production_portrait' || !Array.isArray(project.scenes) ||
        !Array.isArray(project.subtitles)) {
      throw new ProjectError(422, 'editor_project.json has an unsupported project format');
    }
    let end = 0;
    for (const [index, scene] of project.scenes.entries()) {
      if (!scene || scene.startFrame !== end || !Number.isInteger(scene.endFrame) ||
          !validTrim(scene, scene.inFrame === undefined ? scene.startFrame : scene.inFrame,
            scene.outFrame === undefined ? scene.endFrame : scene.outFrame)) {
        const name = typeof scene?.name === 'string' ? ` (${scene.name})` : '';
        throw new ProjectError(422, `Scene ${index + 1}${name} has an invalid source or trim range`);
      }
      if (scene.keyframes !== undefined && !normalizeKeyframes(scene.keyframes, scene)) {
        throw new ProjectError(422, `Scene ${index + 1} has invalid picture keyframes`);
      }
      end = scene.endFrame;
    }
    if (end === 0) throw new ProjectError(422, 'editor_project.json has no scenes');
    if (typeof project.hook !== 'undefined' && (typeof project.hook !== 'string' || !hookIdPattern.test(project.hook))) {
      throw new ProjectError(422, 'editor_project.json has an invalid Hook reference');
    }
    if ('hookAudio' in project && (typeof project.hookAudio !== 'string' || !hookIdPattern.test(project.hookAudio))) {
      throw new ProjectError(422, 'editor_project.json has an invalid Hook audio reference');
    }
    return snapshot(project, source);
  }

  return {
    load: (seed) => serialize(() => read(seed)),
    replaceHookAudio: (expectedRevision, hookAudio) => serialize(async () => {
      const current = await read();
      if (!current || expectedRevision !== current.revision) {
        throw new ProjectError(409, 'The project changed. Reload before saving Hook narration.');
      }
      const { hookAudio: previous, ...project } = current.project;
      if (previous === hookAudio) return current;
      if (hookAudio !== undefined) project.hookAudio = hookAudio;
      return write(project);
    }),
    replaceHook: (expectedRevision, hook) => serialize(async () => {
      const current = await read();
      if (!current || expectedRevision !== current.revision) {
        throw new ProjectError(409, 'The project changed. Reload before rendering or restoring the Hook.');
      }
      const { hook: previous, ...project } = current.project;
      if (hook === previous) return current;
      if (hook !== undefined) project.hook = hook;
      return write(project);
    }),
    framePicture: ({ expectedRevision, sceneIndex, keyframes }) => serialize(async () => {
      const current = await read();
      if (!current) throw new ProjectError(404, 'Open the pilot before editing framing');
      if (expectedRevision !== current.revision) {
        throw new ProjectError(409, 'The project changed in another tab. Your framing draft is still here.');
      }
      const scenes = current.project.scenes;
      const scene = Number.isInteger(sceneIndex) && scenes[sceneIndex];
      const validated = scene && normalizeKeyframes(keyframes, scene);
      if (!scene || (keyframes !== null && !validated)) {
        throw new ProjectError(400, 'Choose two distinct source frames with finite offsets and positive scales');
      }
      const { keyframes: previous, ...replacement } = scene;
      if (JSON.stringify(previous) === JSON.stringify(validated)) return current;
      if (validated) replacement.keyframes = validated;
      return write({ ...current.project, scenes: scenes.map((item, index) => index === sceneIndex ? replacement : item) });
    }),
    trim: ({ expectedRevision, sceneIndex, inFrame, outFrame }) => serialize(async () => {
      const current = await read();
      if (!current) throw new ProjectError(404, 'Open the pilot before trimming');
      if (expectedRevision !== current.revision) {
        throw new ProjectError(409, 'The project changed in another tab. Reload before saving.');
      }
      const scenes = current.project.scenes;
      const scene = Number.isInteger(sceneIndex) && scenes[sceneIndex];
      if (!scene || !validTrim(scene, inFrame, outFrame)) {
        throw new ProjectError(400, 'Choose a non-empty frame range within the original scene');
      }
      if (inFrame === (scene.inFrame ?? scene.startFrame) && outFrame === (scene.outFrame ?? scene.endFrame)) {
        return current;
      }
      const { inFrame: previousIn, outFrame: previousOut, ...replacement } = scene;
      const { startFrame, endFrame } = replacement;
      if (inFrame !== startFrame || outFrame !== endFrame) Object.assign(replacement, { inFrame, outFrame });
      return write({ ...current.project, scenes: scenes.map((item, index) => index === sceneIndex ? replacement : item) });
    }),
    save: (expectedRevision, subtitles, durationMs) => serialize(async () => {
      const current = await read();
      if (!current) throw new ProjectError(404, 'Open the pilot before saving subtitles');
      if (expectedRevision !== current.revision) {
        throw new ProjectError(409, 'Subtitles changed in another tab. Your draft is still here.');
      }
      const validated = validateSubtitles(subtitles, current.project.subtitles, durationMs);
      if (JSON.stringify(validated) === JSON.stringify(current.project.subtitles)) return current;
      return write({ ...current.project, subtitles: validated });
    }),
  };
}
