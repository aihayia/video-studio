import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ProjectError } from './editor-project.mjs';
import { sceneFrameCount } from '../editor/draft-export-state.mjs';
import { validateVisuals, migrateSceneProject, sceneRanges, visualsInRange } from '../editor/visual-instances.mjs';
import { visualTemplates } from '../editor/visual-gallery.mjs';

export function createSceneManager(directory, loadDraft) {
  let pending = Promise.resolve();
  const location = (id) => join(directory, id, 'editor', 'editor_project.json');

  function serialize(operation) {
    const next = pending.then(operation);
    pending = next.catch(() => {});
    return next;
  }

  async function read(id) {
    try {
      const serialized = await readFile(location(id), 'utf8');
      const project = JSON.parse(serialized);
      if (!project || ![2, 3].includes(project.schemaVersion) || project.id !== id || !Array.isArray(project.scenes) ||
          !project.scenes.length || typeof project.revision !== 'string' ||
          new Set(project.scenes.map((scene) => scene?.id)).size !== project.scenes.length ||
          project.scenes.some((scene) => !scene || typeof scene.id !== 'string' || !scene.id ||
            !Number.isSafeInteger(scene.durationFrames) || scene.durationFrames < 1)) {
        throw new ProjectError(422, 'The scene project has an unsupported format.');
      }
      if (project.schemaVersion === 2) {
        let migrated;
        try { migrated = migrateSceneProject(project); }
        catch (error) { throw new ProjectError(422, 'Cannot migrate this project: ' + error.message); }
        const backup = join(directory, id, 'editor', 'editor_project.v2.json');
        try { await writeFile(backup, serialized, { flag: 'wx' }); }
        catch (error) {
          if (error.code !== 'EEXIST') throw error;
          if (await readFile(backup, 'utf8') !== serialized) throw new ProjectError(422, 'A different legacy backup exists. Project was not changed.');
        }
        return write(migrated);
      }
      const issue = validateVisuals(project.visuals, project.scenes, project.tracks);
      if (issue) throw new ProjectError(422, issue);
      return project;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      if (error instanceof SyntaxError) throw new ProjectError(422, 'The scene project contains invalid JSON.');
      throw error;
    }
  }

  async function required(id) {
    const project = await read(id);
    if (!project) throw new ProjectError(404, 'Scene project not found. Open it from its draft first.');
    return project;
  }
  const load = (id) => serialize(() => required(id));

  async function write(project) {
    const folder = join(directory, project.id, 'editor');
    await mkdir(folder, { recursive: true });
    const next = { ...project, revision: randomUUID() };
    const temporary = join(folder, `.${next.revision}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx' });
      await rename(temporary, location(project.id));
    } finally {
      await rm(temporary, { force: true });
    }
    return next;
  }

  function open(id) {
    return serialize(async () => {
      const existing = await read(id);
      if (existing) return existing;
      const draft = await loadDraft(id);
      if (!draft.approvedScript || !draft.scenes.length) {
        throw new ProjectError(409, 'Approve the script and generate scenes before opening the Editor.');
      }
      return write({
        schemaVersion: 3, id, title: 'Video project', sourceDraftId: id, sourceDraftRevision: draft.revision,
        approvedScript: draft.approvedScript, width: 360, height: 640, fps: 15, visuals: [], references: [],
        tracks: [{ id: 'visual-track-1', name: 'Visual 01', kind: 'visual' }],
        scenes: draft.scenes.map((scene, index) => ({
          id: scene.id, title: scene.title?.trim() || `Scene ${index + 1}`,
          narration: scene.narration, visualObjective: scene.goal, durationFrames: sceneFrameCount(scene),
          background: null, transition: 'cut', state: 'empty',
          source: {
            directions: { background: scene.background, manim: scene.manim, web: scene.web },
            ...(scene.visuals && { visuals: scene.visuals }), ...(scene.preview && { preview: scene.preview }),
            ...(scene.take && { take: scene.take }), ...(scene.captions && { captions: scene.captions }),
          },
        })),
      });
    });
  }

  function save(id, body) {
    return serialize(async () => {
      const project = await required(id);
      if (body.revision !== project.revision) {
        throw new ProjectError(409, 'This project changed in another tab. Reload the saved project to continue.');
      }
      if ((body.visuals !== undefined || body.tracks !== undefined) && body.schemaVersion !== 3) {
        throw new ProjectError(409, 'The visual project format changed. Reload this editor before saving.');
      }
      if (!Array.isArray(body.titles) || body.titles.length !== project.scenes.length ||
          body.titles.some((title) => typeof title !== 'string' || !title.trim())) {
        throw new ProjectError(400, 'Every scene needs a nonempty name.');
      }
      const visuals = body.visuals ?? project.visuals ?? [];
      const tracks = body.tracks ?? project.tracks;
      const issue = validateVisuals(visuals, project.scenes, tracks);
      if (issue) throw new ProjectError(400, issue);
      const references = body.references ?? project.references ?? [];
      if (!Array.isArray(references) || references.some((id) => !visualTemplates.some((template) => template.id === id))) {
        throw new ProjectError(400, 'Choose AI references from the Gallery.');
      }
      const ranges = sceneRanges(project.scenes);
      return write({ ...project, visuals, tracks, references: [...new Set(references)],
        scenes: project.scenes.map((scene, index) => {
          const active = visualsInRange(visuals, ranges[index].start, ranges[index].end);
          return { ...scene, title: body.titles[index], state: active.length ? 'draft' : 'empty' };
        }) });
    });
  }

  return { open, load, save };
}
