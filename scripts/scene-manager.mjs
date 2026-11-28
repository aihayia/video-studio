import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ProjectError } from './editor-project.mjs';
import { sceneFrameCount } from '../editor/draft-export-state.mjs';
import { validateVisuals } from '../editor/visual-instances.mjs';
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
      const project = JSON.parse(await readFile(location(id), 'utf8'));
      if (project.schemaVersion !== 2 || project.id !== id || !Array.isArray(project.scenes) ||
          !project.scenes.length || typeof project.revision !== 'string') {
        throw new ProjectError(422, 'The scene project has an unsupported format.');
      }
      return project;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      if (error instanceof SyntaxError) throw new ProjectError(422, 'The scene project contains invalid JSON.');
      throw error;
    }
  }

  async function load(id) {
    const project = await read(id);
    if (!project) throw new ProjectError(404, 'Scene project not found. Open it from its draft first.');
    return project;
  }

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
        schemaVersion: 2, id, title: 'Video project', sourceDraftId: id, sourceDraftRevision: draft.revision,
        approvedScript: draft.approvedScript, width: 360, height: 640, fps: 15, visuals: [], references: [],
        scenes: draft.scenes.map((scene, index) => ({
          id: scene.id, title: scene.title?.trim() || `Scene ${index + 1}`,
          narration: scene.narration, visualObjective: scene.goal, durationFrames: sceneFrameCount(scene),
          background: null, transition: 'cut', visualIds: [], state: 'empty',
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
      const project = await load(id);
      if (body.revision !== project.revision) {
        throw new ProjectError(409, 'This project changed in another tab. Reload the saved project to continue.');
      }
      if (!Array.isArray(body.titles) || body.titles.length !== project.scenes.length ||
          body.titles.some((title) => typeof title !== 'string' || !title.trim())) {
        throw new ProjectError(400, 'Every scene needs a nonempty name.');
      }
      const visuals = body.visuals ?? project.visuals ?? [];
      const issue = validateVisuals(visuals, project.scenes);
      if (issue) throw new ProjectError(400, issue);
      const references = body.references ?? project.references ?? [];
      if (!Array.isArray(references) || references.some((id) => !visualTemplates.some((template) => template.id === id))) {
        throw new ProjectError(400, 'Choose AI references from the Gallery.');
      }
      return write({ ...project, visuals, references: [...new Set(references)],
        scenes: project.scenes.map((scene, index) => {
          const visualIds = visuals.filter((visual) => visual.sceneId === scene.id).map(({ id }) => id);
          return { ...scene, title: body.titles[index], visualIds, state: visualIds.length ? 'draft' : 'empty' };
        }) });
    });
  }

  return { open, load, save };
}
