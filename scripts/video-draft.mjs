import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ProjectError } from './editor-project.mjs';
import { pcmWaveDuration } from './draft-speech.mjs';

function text(value, label, max, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new ProjectError(400, `${label} needs ${required ? 'nonempty ' : ''}text up to ${max} characters.`);
  }
  return value;
}

function duration(value, label, max) {
  if (!Number.isFinite(value) || value <= 0 || value > max) {
    throw new ProjectError(400, `${label} must be between 0 and ${max} seconds.`);
  }
  return value;
}

function sceneFields(scene) {
  return {
    goal: text(scene.goal, 'Scene goal', 2000),
    seconds: duration(scene.seconds, 'Scene duration', 600),
    background: text(scene.background, 'Background direction', 3000, false),
    manim: text(scene.manim, 'Manim direction', 3000, false),
    web: text(scene.web, 'Web direction', 3000, false),
  };
}

function reviewScenes(result, script) {
  if (!Array.isArray(result?.scenes) || !result.scenes.length || result.scenes.length > 60) {
    throw new ProjectError(502, 'AI must return between 1 and 60 scenes.');
  }
  let offset = 0;
  try {
    return result.scenes.map((scene, index) => {
      const ending = text(scene.ending, 'Scene ending', 2000);
      const last = index === result.scenes.length - 1;
      const match = last ? script.trimEnd().length - ending.length : script.indexOf(ending, offset);
      if (match < offset || !script.startsWith(ending, match)) throw new Error('Scene ending is missing');
      const end = last ? script.length : match + ending.length;
      const narration = script.slice(offset, end);
      offset = end;
      return { id: `scene-${index + 1}`, narration, ...sceneFields(scene) };
    });
  } catch {
    throw new ProjectError(502, 'AI scene boundaries or directions were invalid. Try generating scenes again.');
  }
}

export function createVideoDrafts(directory, generate, listVoices, synthesize) {
  let writes = Promise.resolve();
  const file = (id) => join(directory, `${id}.json`);
  const takeDirectory = (draft) => join(directory, draft.id, 'narration', draft.takeSet);

  async function load(id) {
    try {
      return JSON.parse(await readFile(file(id), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new ProjectError(404, 'Video draft not found.');
    }
  }

  async function save(draft) {
    const snapshot = { ...draft, revision: randomUUID() };
    await mkdir(directory, { recursive: true });
    const temporary = join(directory, `.${snapshot.revision}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' });
      await rename(temporary, file(draft.id));
    } finally {
      await rm(temporary, { force: true });
    }
    return snapshot;
  }

  function create(body) {
    if (!['topic', 'article', 'script'].includes(body.inputType) ||
        !['explainer', 'animated', 'walkthrough'].includes(body.preset)) {
      throw new ProjectError(400, 'Choose a content type and video preset.');
    }
    const content = text(body.content, 'Source content', 24000);
    return save({
      id: randomUUID(), inputType: body.inputType, content, preset: body.preset,
      audience: text(body.audience, 'Audience', 200), language: text(body.language, 'Language', 100),
      duration: duration(body.duration, 'Target duration', 600),
      direction: '', sources: [], script: body.inputType === 'script' ? content : '', approvedScript: null, scenes: [],
    });
  }

  function checkRevision(draft, revision) {
    if (draft.revision !== revision) throw new ProjectError(409, 'The draft changed. Reload before continuing.');
  }

  async function narrationFile(id, set, filename) {
    const draft = await load(id);
    if (draft.takeSet !== set || !draft.scenes.some(({ take }) => take?.filename === filename)) {
      throw new ProjectError(404, 'Narration take not found.');
    }
    return join(takeDirectory(draft), filename);
  }

  async function update(id, action, body) {
    const draft = await load(id);
    checkRevision(draft, body.revision);
    const { inputType, content, preset, audience, language, duration: targetDuration } = draft;
    const brief = { inputType, content, preset, audience, language, targetDuration };
    let changes;
    let wave;
    let filename;
    switch (action) {
      case 'research': {
        const result = await generate('research', brief);
        changes = { direction: text(result.direction, 'Research direction', 16000), sources: result.sources };
        break;
      }
      case 'script': {
        const direction = text(body.direction, 'Direction', 16000, false);
        const result = await generate('script', { ...brief, direction, sources: draft.sources });
        changes = { direction, script: text(result.script, 'Script', 24000), approvedScript: null, scenes: [],
          takeSet: draft.voice ? randomUUID() : undefined };
        break;
      }
      case 'approve': {
        const script = text(body.script, 'Script', 24000);
        const direction = text(body.direction ?? draft.direction, 'Direction', 16000, false);
        changes = { script, direction, approvedScript: script };
        if (script !== draft.approvedScript) {
          Object.assign(changes, { scenes: [], takeSet: draft.voice ? randomUUID() : undefined });
        }
        break;
      }
      case 'scenes': {
        if (draft.approvedScript === null) throw new ProjectError(409, 'Approve the script before generating scenes.');
        if (draft.scenes.length) throw new ProjectError(409, 'The approved script already has a scene plan.');
        const result = await generate('scenes', { preset, audience, language, targetDuration, approvedScript: draft.approvedScript });
        changes = { scenes: reviewScenes(result, draft.approvedScript) };
        break;
      }
      case 'voice': {
        const voice = (await listVoices()).find(({ id }) => id === body.voice);
        if (!voice) throw new ProjectError(400, 'Choose a narration voice.');
        if (!voice.available) throw new ProjectError(503, voice.reason || 'That narration voice is unavailable.');
        if (draft.voice === voice.id) return draft;
        changes = { voice: voice.id, takeSet: randomUUID(), scenes: draft.scenes.map(({ take, ...scene }) => scene) };
        break;
      }
      case 'narrate': {
        const scene = Number.isInteger(body.index) && draft.scenes[body.index];
        if (!scene || !draft.approvedScript || !draft.voice) {
          throw new ProjectError(409, 'Approve the script, generate scenes, and choose a narration voice first.');
        }
        if (scene.take) return draft;
        const voice = (await listVoices()).find(({ id }) => id === draft.voice);
        if (!voice?.available) throw new ProjectError(503, voice?.reason || 'The selected narration voice is unavailable.');
        wave = await synthesize({ text: scene.narration, voice: draft.voice });
        filename = `scene-${scene.id}.wav`;
        const take = {
          filename, seconds: pcmWaveDuration(wave),
          url: `/api/video-drafts/${id}/audio/${draft.takeSet}/${filename}`,
        };
        changes = { scenes: draft.scenes.with(body.index, { ...scene, take }) };
        break;
      }
      case 'scene':
      case 'regenerate-scene': {
        if (!Number.isInteger(body.index) || !draft.scenes[body.index]) {
          throw new ProjectError(404, 'Scene not found.');
        }
        const selected = draft.scenes[body.index];
        const fields = action === 'scene' ? body : await generate(action, {
          preset, audience, language, approvedScript: draft.approvedScript, scene: selected,
        });
        changes = { scenes: draft.scenes.with(body.index, { ...selected, ...sceneFields(fields) }) };
        break;
      }
      default:
        throw new ProjectError(404, 'Draft action not found.');
    }
    const next = writes.then(async () => {
      checkRevision(await load(id), body.revision);
      if (wave) {
        await mkdir(takeDirectory(draft), { recursive: true });
        await writeFile(join(takeDirectory(draft), filename), wave);
      }
      return save({ ...draft, ...changes });
    });
    writes = next.catch(() => {});
    return next;
  }

  return { create, load, update, narrationFile };
}
