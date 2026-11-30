import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ProjectError } from './editor-project.mjs';
import { pcmWaveDuration } from './draft-speech.mjs';
import { captionIssue, draftExportIssues, draftFps, sceneFrameCount } from '../editor/draft-export-state.mjs';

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

function visualSources(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProjectError(400, 'Provide the scene layer sources.');
  }
  const backgroundColor = text(value.backgroundColor ?? '', 'Background color', 7, false);
  if (backgroundColor && !/^#[0-9a-f]{6}$/i.test(backgroundColor)) {
    throw new ProjectError(400, 'Enter a background color like #142028 or leave it blank.');
  }
  return { backgroundColor,
    background: text(value.background ?? '', 'Background HTML', 16000, false),
    manim: text(value.manim ?? '', 'Manim Python', 16000, false),
    web: text(value.web ?? '', 'Live web HTML', 16000, false),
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

export function createVideoDrafts(directory, generate, listVoices, synthesize, renderManim, checkWeb, buildExport, listModels) {
  let writes = Promise.resolve();
  const file = (id) => join(directory, `${id}.json`);
  const takeDirectory = (draft) => join(directory, draft.id, 'narration', draft.takeSet);
  const visualDirectory = (id) => join(directory, id, 'visuals');
  const manimArtifact = (id, artifact) => join(visualDirectory(id), `${artifact}.webm`);
  const exportDirectory = (id) => join(directory, id, 'exports');

  async function load(id) {
    try {
      const draft = JSON.parse(await readFile(file(id), 'utf8'));
      return draft.ai?.provider === 'openai' || !draft.ai
        ? { ...draft, ai: { provider: 'codex', model: '' } }
        : draft;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new ProjectError(404, 'Video draft not found.');
    }
  }

  async function save(draft, revision = randomUUID()) {
    const snapshot = { ...draft, revision };
    await mkdir(directory, { recursive: true });
    const temporary = join(directory, `.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' });
      await rename(temporary, file(draft.id));
    } finally {
      await rm(temporary, { force: true });
    }
    return snapshot;
  }

  async function aiSelection(value) {
    if (!['codex', 'gemini'].includes(value?.provider) || typeof value.model !== 'string') {
      throw new ProjectError(400, 'Choose an AI provider and model.');
    }
    const { provider, model } = value;
    if (provider === 'codex' && !model) return { provider, model };
    if (!model || !(await listModels(provider)).some(({ id }) => id === model)) {
      throw new ProjectError(400, 'Choose a model from the available model list.');
    }
    return { provider, model };
  }

  async function create(body) {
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
      ...(body.ai !== undefined && { ai: await aiSelection(body.ai) }),
    });
  }

  function checkRevision(draft, revision) {
    if (draft.revision !== revision) throw new ProjectError(409, 'The draft changed. Reload before continuing.');
  }

  function serialized(operation) {
    const next = writes.then(operation);
    writes = next.catch(() => {});
    return next;
  }

  async function exportFile(id, bundle, extension) {
    const draft = await load(id);
    if (draft.export?.id !== bundle) throw new ProjectError(404, 'Draft export not found.');
    if (draft.export.captionsUrl) {
      return join(exportDirectory(id), bundle, extension === 'vtt' ? 'captions.vtt' : 'draft.mp4');
    }
    if (extension !== 'mp4') throw new ProjectError(404, 'This draft export has no captions.');
    return join(exportDirectory(id), `${bundle}.mp4`);
  }

  async function publishExport(draft, origin) {
    const issues = draftExportIssues(draft);
    if (issues.length) throw new ProjectError(422, issues.join(' '));
    const directory = exportDirectory(draft.id);
    await mkdir(directory, { recursive: true });
    const staging = await mkdtemp(join(directory, '.capture-'));
    const hasCaptions = draft.scenes.some(({ captions }) => captions?.length);
    const ready = join(staging, 'ready');
    const output = join(ready, 'draft.mp4');
    const captionsOutput = hasCaptions ? join(ready, 'captions.vtt') : undefined;
    const bundle = randomUUID();
    const destination = join(directory, hasCaptions ? bundle : `${bundle}.mp4`);
    try {
      await mkdir(ready);
      await buildExport({ draft, origin, output, captionsOutput, staging, narrationDirectory: takeDirectory(draft) });
      for (const path of [output, captionsOutput].filter(Boolean)) {
        const file = await stat(path).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (!file?.isFile() || !file.size) throw new ProjectError(422, 'Draft export did not produce the expected files.');
      }
      return await serialized(async () => {
        checkRevision(await load(draft.id), draft.revision);
        await rename(hasCaptions ? ready : output, destination);
        try {
          const base = `/api/video-drafts/${draft.id}/exports/${bundle}`;
          const exported = { id: bundle, revision: draft.revision,
            url: base + '.mp4', ...(hasCaptions && { captionsUrl: base + '.vtt' }) };
          return await save({ ...draft, export: exported }, draft.revision);
        } catch (error) {
          await rm(destination, { recursive: hasCaptions, force: true });
          throw error;
        }
      });
    } catch (error) {
      checkRevision(await load(draft.id), draft.revision);
      throw error;
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }

  async function narrationFile(id, set, filename) {
    const draft = await load(id);
    const url = `/api/video-drafts/${id}/audio/${set}/${filename}`;
    if (!draft.scenes.some(({ take, preview }) => take?.url === url || preview?.narrationUrl === url)) {
      throw new ProjectError(404, 'Narration take not found.');
    }
    return join(takeDirectory({ ...draft, takeSet: set }), filename);
  }

  async function manimFile(id, artifact) {
    const draft = await load(id);
    if (!draft.scenes.some(({ preview }) => preview?.artifact === artifact)) {
      throw new ProjectError(404, 'Manim artifact not found.');
    }
    return manimArtifact(id, artifact);
  }

  async function update(id, action, body, origin) {
    const draft = await load(id);
    checkRevision(draft, body.revision);
    if (action === 'export') return publishExport(draft, origin);
    const { inputType, content, preset, audience, language, duration: targetDuration } = draft;
    const brief = { inputType, content, preset, audience, language, targetDuration };
    const generateWithSelection = (stage, input) => generate(stage, input, draft.ai);
    let changes;
    let wave;
    let filename;
    let native;
    let artifact;
    switch (action) {
      case 'ai-settings':
        changes = { ai: await aiSelection(body.ai) };
        break;
      case 'research': {
        const result = await generateWithSelection('research', brief);
        changes = { direction: text(result.direction, 'Research direction', 16000), sources: result.sources };
        break;
      }
      case 'script': {
        const direction = text(body.direction, 'Direction', 16000, false);
        const result = await generateWithSelection('script', { ...brief, direction, sources: draft.sources });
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
        const result = await generateWithSelection('scenes', { preset, audience, language, targetDuration, approvedScript: draft.approvedScript });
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
        const fields = action === 'scene' ? body : await generateWithSelection(action, {
          preset, audience, language, approvedScript: draft.approvedScript, scene: selected,
        });
        changes = { scenes: draft.scenes.with(body.index, { ...selected, ...sceneFields(fields) }) };
        break;
      }
      case 'captions': {
        const scene = Number.isInteger(body.index) && draft.scenes[body.index];
        if (!scene) throw new ProjectError(404, 'Scene not found.');
        const issue = captionIssue(scene, body.cues);
        if (issue) throw new ProjectError(400, issue);
        const captions = body.cues.map(({ start_ms, end_ms, text }) => ({ start_ms, end_ms, text }));
        changes = { scenes: draft.scenes.with(body.index, { ...scene, captions }) };
        break;
      }
      case 'visuals':
      case 'save-visuals':
      case 'render-visuals': {
        const scene = Number.isInteger(body.index) && draft.scenes[body.index];
        if (!scene || draft.approvedScript === null) throw new ProjectError(404, 'Approved scene not found.');
        const frames = sceneFrameCount(scene);
        if (action === 'render-visuals') {
          if (!scene.visuals) throw new ProjectError(409, 'Save scene source before rendering.');
          const { revision: sourceRevision, sources } = scene.visuals;
          if (frames > 9000) throw new ProjectError(422, 'Keep the scene preview at or below 600 seconds.');
          await checkWeb(sources, frames, draftFps);
          const nativeKey = sources.manim.trim() ? createHash('sha256')
            .update(JSON.stringify([frames, sources.manim])).digest('hex') : null;
          artifact = nativeKey && nativeKey === scene.preview?.nativeKey ? scene.preview.artifact : null;
          if (artifact && !(await access(manimArtifact(id, artifact)).then(() => true, () => false))) artifact = null;
          if (nativeKey && !artifact) {
            native = await renderManim({ source: sources.manim, frames });
            if (!Buffer.isBuffer(native) || !native.length) throw new ProjectError(422, 'Manim returned no artifact.');
            artifact = randomUUID();
          }
          const preview = { sourceRevision, sources, frames, fps: draftFps, nativeKey, artifact,
            manimUrl: artifact ? `/api/video-drafts/${id}/manim/${artifact}.webm` : null,
            narrationUrl: scene.take?.url ?? null };
          changes = { scenes: draft.scenes.with(body.index, { ...scene, preview }) };
        } else {
          const source = action === 'save-visuals' ? body.sources : await generateWithSelection('visuals', {
            preset, audience, language, narration: scene.narration, goal: scene.goal,
            directions: { background: scene.background, manim: scene.manim, web: scene.web },
            frames, fps: draftFps, narrationSeconds: scene.take?.seconds ?? null,
          });
          const visuals = { sources: visualSources(source), revision: randomUUID() };
          changes = { scenes: draft.scenes.with(body.index, { ...scene, visuals }) };
        }
        break;
      }
      default:
        throw new ProjectError(404, 'Draft action not found.');
    }
    return serialized(async () => {
      checkRevision(await load(id), body.revision);
      if (wave) {
        await mkdir(takeDirectory(draft), { recursive: true });
        await writeFile(join(takeDirectory(draft), filename), wave);
      }
      if (native) {
        await mkdir(visualDirectory(id), { recursive: true });
        await writeFile(manimArtifact(id, artifact), native, { flag: 'wx' });
      }
      return save({ ...draft, ...changes });
    });
  }

  return { create, load, update, narrationFile, manimFile, exportFile };
}
