import { createReadStream } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { createProjectStore, ProjectError } from './editor-project.mjs';
import { exportRevision } from './editor-export.mjs';
import { hookVideo, readHookSource, renderHook as defaultRenderHook, renderInContainer } from './editor-hook.mjs';
import { audioVideo, prepareAudioVideo, readWave } from './editor-audio.mjs';
import { normalizeKeyframes } from '../editor/framing.mjs';
import { createVideoDrafts } from './video-draft.mjs';
import { createSceneManager } from './scene-manager.mjs';
import { generateVideoDraft, listAiModels as defaultListAiModels } from './video-draft-ai.mjs';
import { listNarrationVoices as defaultListVoices, synthesizeNarration as defaultSynthesizeNarration } from './draft-speech.mjs';
import { checkDraftWeb } from './draft-web.mjs';
import { layerFramePolicy } from '../editor/scene-layer.mjs';
import { buildDraftExport } from './draft-export.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const editorBuild = join(root, 'editor/dist');
const videoName = 'database-index-clean-preview.mp4';
const captionName = 'database-index-synthetic.vtt';
const draftMedia = [
  ['/draft-preview/video', 'storyboard-preview-narrated.mp4', 'video/mp4'],
  ['/draft-preview/captions.vtt', 'captions.vtt', 'text/vtt; charset=utf-8'],
];
const storyboard = join(root, 'docs/planning/tasks/ph02/storyboard/plan.md');
const profiles = join(root, 'configs/render_profiles/defaults.toml');

function selectedVideo(projectDirectory, originalVideo, { hook, hookAudio }) {
  if (hookAudio) return audioVideo(projectDirectory, hookAudio, hook);
  return hook ? hookVideo(projectDirectory, hook) : originalVideo;
}

function requireLocalEditor(request, message = 'Open the local editor to edit the Hook.') {
  const { host, origin } = request.headers;
  if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host ?? '') ||
      (origin && origin !== `http://${host}`)) {
    throw new ProjectError(403, message);
  }
}

async function fileInfo(path) {
  const info = await stat(path).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  return info?.isFile() ? info : null;
}

function seconds(value) {
  const [hours, minutes, remainder] = value.split(':').map(Number);
  return hours * 3600 + minutes * 60 + remainder;
}

async function pilot(mediaDirectory, projectDirectory, store) {
  const [script, profileConfig, video, captions] = await Promise.all([
    readFile(storyboard, 'utf8'),
    readFile(profiles, 'utf8'),
    fileInfo(join(mediaDirectory, videoName)),
    readFile(join(mediaDirectory, captionName), 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return '';
    }),
  ]);
  const sourceScenes = Array.from(script.matchAll(/^\| 0[1-6] · (.*?) \| (\d+)–(\d+) s \|/gm),
    ([, name, start, end]) => ({ name, start: Number(start), end: Number(end) }));
  const sourceSubtitles = Array.from(captions.matchAll(/^(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})\r?\n([^\r\n]+)/gm),
    ([, start, end, text], index) => ({
      id: `cue-${index + 1}`, startMs: Math.round(seconds(start) * 1000),
      endMs: Math.round(seconds(end) * 1000), text,
    }));
  const profile = profileConfig.match(/^\[production_portrait\]\s+width = (\d+)\s+height = (\d+)\s+fps = (\d+)/m);
  if (!profile || sourceScenes.length !== 6) throw new Error('Pilot timing data is unavailable');
  const [width, height, fps] = profile.slice(1).map(Number);
  const seed = {
    schemaVersion: 1, projectId: 'database-index', profileId: 'production_portrait',
    scenes: sourceScenes.map(({ name, start, end }) => ({ name, startFrame: start * fps, endFrame: end * fps })),
    subtitles: sourceSubtitles,
  };
  const saved = await store.load(video?.size && sourceSubtitles.length ? seed : null);
  const project = saved?.project ?? seed;
  const activeVideo = project.hook || project.hookAudio
    ? await fileInfo(selectedVideo(projectDirectory, join(mediaDirectory, videoName), project)) : video;
  let frameCount = 0;
  const scenes = project.scenes.map(({ name, startFrame, endFrame, inFrame = startFrame, outFrame = endFrame, keyframes }) => {
    const timelineStart = frameCount;
    frameCount += outFrame - inFrame;
    return { name, start: timelineStart / fps, end: frameCount / fps, timelineStart,
      timelineEnd: frameCount, startFrame, endFrame, inFrame, outFrame,
      keyframes: normalizeKeyframes(keyframes, { startFrame, endFrame }) };
  });
  return {
    available: Boolean(activeVideo?.size && saved), missingVideo: !activeVideo?.size, width, height, fps,
    videoSource: project.hookAudio ? `/media/hook-audio/${project.hookAudio}/${project.hook ?? 'original'}.mp4`
      : project.hook ? `/media/hook/${project.hook}.mp4` : '/media/video',
    hookAudioReplacement: Boolean(project.hookAudio),
    frameCount, duration: frameCount / fps, sourceDuration: project.scenes.at(-1).endFrame / fps,
    scenes, subtitles: project.subtitles, revision: saved?.revision ?? null,
  };
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const suffix = !match[1];
  const start = suffix ? Math.max(0, size - Number(match[2])) : Number(match[1]);
  const end = !suffix && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && start <= end ? { start, end } : null;
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ProjectError(415, 'This operation requires JSON');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= 128 * 1024) chunks.push(chunk);
  }
  if (length > 128 * 1024) throw new ProjectError(413, 'Request is too large');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ProjectError(400, 'Request is invalid JSON');
  }
}

function json(response, status, value, head = false) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    .end(head ? undefined : JSON.stringify(value));
}

export function createPreviewServer({
  mediaDirectory = join(root, '.local-render/database-index'),
  projectDirectory = join(root, '.local-render/editor/database-index'),
  draftPreviewDirectory,
  videoDraftDirectory = join(root, '.local-render/editor/video-drafts'),
  generateDraft = generateVideoDraft,
  listAiModels = defaultListAiModels,
  listNarrationVoices = defaultListVoices,
  synthesizeNarration = defaultSynthesizeNarration,
  renderDraftManim = ({ source, frames }) => renderInContainer(source, { label: 'Manim', args: ['--draft-frames', String(frames)] }),
  checkDraftLayers = checkDraftWeb,
  exportDraft = (options) => buildDraftExport({ root, ...options }),
  renderHook = defaultRenderHook,
} = {}) {
  const store = createProjectStore(projectDirectory);
  const videoDrafts = createVideoDrafts(videoDraftDirectory, generateDraft, listNarrationVoices, synthesizeNarration,
    renderDraftManim, checkDraftLayers, exportDraft, listAiModels);
  const sceneManager = createSceneManager(videoDraftDirectory, videoDrafts.load);
  let exporting = false;
  let rendering = false;
  let renderingDraft = false;
  let exportingDraft = false;
  const originalVideo = join(mediaDirectory, videoName);
  const loadPilot = () => pilot(mediaDirectory, projectDirectory, store);
  async function prepareCombination(take, hook, wave) {
    if (!take) return;
    const output = audioVideo(projectDirectory, take, hook);
    if (!wave && (await fileInfo(output))?.size) return;
    await prepareAudioVideo({ root, output, wave, picture: selectedVideo(projectDirectory, originalVideo, { hook }) });
  }
  const routes = new Map([
    ['/', [join(editorBuild, 'index.html'), 'text/html; charset=utf-8']],
    ['/media/video', [join(mediaDirectory, videoName), 'video/mp4']],
  ]);
  routes.set('/new-video', routes.get('/'));
  routes.set('/scene-editor', routes.get('/'));
  routes.set('/draft-capture', routes.get('/'));
  if (draftPreviewDirectory) {
    routes.set('/draft-preview', routes.get('/'));
    for (const [path, filename, type] of draftMedia) {
      routes.set(path, [join(draftPreviewDirectory, filename), type]);
    }
  }
  return createServer(async (request, response) => {
    try {
      const { pathname: path, searchParams } = new URL(request.url, 'http://127.0.0.1');
      if (path === '/draft-capture') requireLocalEditor(request, 'Open Video Studio locally to capture a draft.');
      if (path === '/api/narration-voices' && request.method === 'GET') {
        requireLocalEditor(request, 'Open Video Studio locally to access narration voices.');
        json(response, 200, await listNarrationVoices());
        return;
      }
      if (path === '/api/ai-models' && request.method === 'GET') {
        requireLocalEditor(request, 'Open Video Studio locally to access AI models.');
        const provider = searchParams.get('provider');
        if (!['codex', 'gemini'].includes(provider)) throw new ProjectError(400, 'Choose a supported AI provider.');
        json(response, 200, await listAiModels(provider));
        return;
      }
      const draftRoute = /^\/api\/video-drafts(?:\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})(?:\/([a-z-]+))?)?$/.exec(path);
      const projectRoute = /^\/api\/editor-projects\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(path);
      if (projectRoute) {
        requireLocalEditor(request, 'Open Video Studio locally to access scene projects.');
        if (request.method === 'GET') json(response, 200, await sceneManager.load(projectRoute[1]));
        else if (request.method === 'POST') {
          json(response, 200, await sceneManager.save(projectRoute[1], (await readJson(request)) ?? {}));
        } else response.writeHead(405, { Allow: 'GET, POST' }).end();
        return;
      }
      if (draftRoute) {
        requireLocalEditor(request, 'Open Video Studio locally to access video drafts.');
        const [, id, action] = draftRoute;
        if (id && action === 'open-editor' && request.method === 'POST') {
          await readJson(request);
          json(response, 200, await sceneManager.open(id));
          return;
        }
        if (request.method === 'GET' && id && !action) {
          json(response, 200, await videoDrafts.load(id));
        } else if (request.method === 'POST' && (!id || action)) {
          const body = (await readJson(request)) ?? {};
          const render = action === 'render-visuals';
          const exportVideo = action === 'export';
          if (render && renderingDraft) throw new ProjectError(409, 'A draft scene render is already running.');
          if (exportVideo && exportingDraft) throw new ProjectError(409, 'A draft export is already running.');
          if (render) renderingDraft = true;
          if (exportVideo) exportingDraft = true;
          try {
            const origin = `http://127.0.0.1:${request.socket.localPort}`;
            const draft = id ? await videoDrafts.update(id, action, body, origin) : await videoDrafts.create(body);
            json(response, id ? 200 : 201, draft);
          } finally {
            if (render) renderingDraft = false;
            if (exportVideo) exportingDraft = false;
          }
        } else {
          response.writeHead(405, { Allow: id && !action ? 'GET' : 'POST' }).end();
        }
        return;
      }
      if (path === '/pilot/hook-audio' && ['PUT', 'DELETE'].includes(request.method)) {
        requireLocalEditor(request);
        const snapshot = await store.load();
        if (!snapshot || request.headers['if-match'] !== `"${snapshot.revision}"`) {
          throw new ProjectError(409, 'The project changed. Reload before saving Hook narration.');
        }
        const take = request.method === 'PUT' ? randomUUID().replaceAll('-', '') : undefined;
        if (take) {
          const wave = await readWave(request);
          const { hook } = snapshot.project;
          const output = audioVideo(projectDirectory, take, hook);
          const directory = dirname(output);
          try {
            await prepareCombination(take, hook, wave);
            await store.replaceHookAudio(snapshot.revision, take);
          } catch (error) {
            await rm(output, { force: true });
            await rm(join(directory, 'take.wav'), { force: true });
            await rmdir(directory).catch((failure) => { if (failure.code !== 'ENOENT') throw failure; });
            throw error;
          }
        } else {
          await store.replaceHookAudio(snapshot.revision, undefined);
        }
        json(response, 200, await loadPilot());
        return;
      }
      if (path === '/pilot/hook' && request.method === 'GET') {
        const snapshot = await store.load();
        const hook = snapshot?.project.hook;
        json(response, 200, { source: await readHookSource(root, projectDirectory, hook),
          replacement: Boolean(hook), revision: snapshot?.revision ?? null });
        return;
      }
      if (path === '/pilot/hook' && request.method === 'PUT') {
        requireLocalEditor(request);
        const { source, expectedRevision } = (await readJson(request)) ?? {};
        const snapshot = await store.load();
        if (!snapshot || expectedRevision !== snapshot.revision) {
          throw new ProjectError(409, 'The project changed. Reload before rendering or restoring the Hook.');
        }
        if (source === null) {
          await prepareCombination(snapshot.project.hookAudio);
          await store.replaceHook(expectedRevision, undefined);
          json(response, 200, await loadPilot());
          return;
        }
        if (typeof source !== 'string' || !source.trim() || Buffer.byteLength(source) > 128 * 1024) {
          throw new ProjectError(400, 'Enter valid Python source for the Hook.');
        }
        if (!(await fileInfo(originalVideo))?.size) throw new ProjectError(404, 'The original pilot video is missing.');
        if (rendering) throw new ProjectError(409, 'A Hook render is already running.');
        const id = randomUUID().replaceAll('-', '');
        const output = hookVideo(projectDirectory, id);
        const directory = dirname(output);
        rendering = true;
        let published = false;
        try {
          await mkdir(directory, { recursive: true });
          await renderHook({ root, cleanVideo: originalVideo, source, output });
          await writeFile(join(directory, 'source.py'), source, 'utf8');
          await prepareCombination(snapshot.project.hookAudio, id);
          await store.replaceHook(expectedRevision, id);
          published = true;
          json(response, 200, await loadPilot());
        } finally {
          rendering = false;
          await rm(join(directory, 'hook.mp4'), { force: true });
          if (!published) {
            if (snapshot.project.hookAudio) {
              await rm(audioVideo(projectDirectory, snapshot.project.hookAudio, id), { force: true });
            }
            await rm(output, { force: true });
            await rm(join(directory, 'source.py'), { force: true });
            await rmdir(directory).catch((error) => { if (error.code !== 'ENOENT') throw error; });
          }
        }
        return;
      }
      if (path === '/pilot/export' && request.method === 'POST') {
        const data = await readJson(request);
        const snapshot = await store.load();
        if (!snapshot) throw new ProjectError(404, 'Open the pilot before exporting');
        if (data?.revision !== snapshot.revision) {
          throw new ProjectError(409, 'The saved revision changed. Reload the project before exporting.');
        }
        const cleanVideo = selectedVideo(projectDirectory, originalVideo, snapshot.project);
        if (!(await fileInfo(cleanVideo).catch(() => {
          throw new ProjectError(422, `${videoName} is unreadable`);
        }))) throw new ProjectError(404, snapshot.project.hookAudio ? 'Saved Hook narration media is missing.' : `${videoName} is missing`);
        if (exporting) throw new ProjectError(409, 'An export is already running.');
        exporting = true;
        try {
          const result = await exportRevision({ root, projectDirectory, cleanVideo, mediaDirectory, snapshot });
          const url = `/exports/${result.bundle}`;
          json(response, 201, { revision: result.revision, video: `${url}/database-index.mp4`,
            captions: `${url}/database-index.vtt` });
        } finally {
          exporting = false;
        }
        return;
      }
      if ((path === '/pilot/trim' || path === '/pilot/framing') && request.method === 'PUT') {
        const data = await readJson(request);
        const view = await loadPilot();
        if (!view.available) throw new ProjectError(404, 'Pilot assets are unavailable');
        const framing = path === '/pilot/framing';
        const saved = await (framing ? store.framePicture(data ?? {}) : store.trim(data ?? {}));
        json(response, 200, { revision: saved.revision,
          ...(framing && { keyframes: saved.project.scenes[data.sceneIndex].keyframes ?? null }) });
        return;
      }
      if (path === '/pilot/subtitles' && request.method === 'PUT') {
        const data = await readJson(request);
        const view = await loadPilot();
        if (!view.available) throw new ProjectError(404, 'Pilot assets are unavailable');
        const saved = await store.save(data?.expectedRevision, data?.subtitles, Math.round(view.sourceDuration * 1000));
        json(response, 200, { revision: saved.revision, subtitles: saved.project.subtitles });
        return;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      if (path === '/pilot') {
        json(response, 200, await loadPilot(), request.method === 'HEAD');
        return;
      }
      const download = /^\/exports\/([a-f0-9]{12}-[a-f0-9]{8})\/(database-index\.(mp4|vtt))$/.exec(path);
      const asset = /^\/assets\/(index-[a-zA-Z0-9_-]+\.(js|css))$/.exec(path);
      const hook = /^\/media\/hook\/([a-f0-9]{32})\.mp4$/.exec(path);
      const audio = /^\/media\/hook-audio\/([a-f0-9]{32})\/(original|[a-f0-9]{32})\.mp4$/.exec(path);
      const narration = /^\/api\/video-drafts\/([a-f0-9-]{36})\/audio\/([a-f0-9-]{36})\/(scene-scene-[1-9][0-9]*\.wav)$/.exec(path);
      const manim = /^\/api\/video-drafts\/([a-f0-9-]{36})\/manim\/([a-f0-9-]{36})\.webm$/.exec(path);
      const draftExport = /^\/api\/video-drafts\/([a-f0-9-]{36})\/exports\/([a-f0-9-]{36})\.(mp4|vtt)$/.exec(path);
      if (narration || manim || draftExport) requireLocalEditor(request, 'Open Video Studio locally to play draft media.');
      const route = draftExport ? [await videoDrafts.exportFile(...draftExport.slice(1)),
        draftExport[3] === 'mp4' ? 'video/mp4' : 'text/vtt; charset=utf-8']
        : manim ? [await videoDrafts.manimFile(...manim.slice(1)), 'video/webm']
        : narration ? [await videoDrafts.narrationFile(...narration.slice(1)), 'audio/wav'] : download ? [
        join(mediaDirectory, 'exports', download[1], download[2]),
        download[3] === 'mp4' ? 'video/mp4' : 'text/vtt; charset=utf-8',
      ] : asset ? [
        join(editorBuild, 'assets', asset[1]),
        asset[2] === 'js' ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8',
      ] : hook ? [hookVideo(projectDirectory, hook[1]), 'video/mp4']
        : audio ? [audioVideo(projectDirectory, audio[1], audio[2]), 'video/mp4'] : routes.get(path);
      const info = route && await fileInfo(route[0]);
      if (!info) {
        if (path === '/' || path === '/new-video' || path === '/scene-editor' || path === '/draft-capture' || (path === '/draft-preview' && draftPreviewDirectory)) {
          response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
            .end('Editor build missing. Run npm ci and npm run build from the repository root.');
          return;
        }
        response.writeHead(404).end('File unavailable');
        return;
      }
      const headers = { 'Content-Type': route[1], 'Content-Length': info.size };
      let range;
      if (download) headers['Content-Disposition'] = `attachment; filename="${download[2]}"`;
      if (narration || manim || draftExport) headers['Cache-Control'] = 'no-store';
      if (path === '/new-video' || path === '/draft-capture') headers['Content-Security-Policy'] = layerFramePolicy;
      if (route[1] === 'video/mp4' || narration || manim) {
        headers['Accept-Ranges'] = 'bytes';
        if (request.headers.range) {
          range = byteRange(request.headers.range, info.size);
          if (!range) {
            response.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
            return;
          }
          headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
          headers['Content-Length'] = range.end - range.start + 1;
        }
      }
      response.writeHead(range ? 206 : 200, headers);
      if (request.method === 'HEAD') response.end();
      else await pipeline(createReadStream(route[0], range), response);
    } catch (error) {
      if (!response.headersSent && !response.destroyed) {
        json(response, error instanceof ProjectError ? error.status : 500,
          { error: error instanceof ProjectError ? error.message : 'Preview unavailable' });
      }
      else if (!response.destroyed) response.destroy(error);
    }
  });
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { 'draft-preview': { type: 'string' } } });
    const draftPreviewDirectory = values['draft-preview'];
    if (draftPreviewDirectory !== undefined) {
      if (!draftPreviewDirectory.trim()) throw new Error('Pass a bundle directory to --draft-preview.');
      for (const [, filename] of draftMedia) {
        const path = join(draftPreviewDirectory, filename);
        if (!(await fileInfo(path).catch(() => null))?.size) {
          throw new Error(`Draft preview file missing, empty or inaccessible: ${path}`);
        }
      }
    }
    const port = Number(process.env.PORT || 4173);
    createPreviewServer({ draftPreviewDirectory }).listen(port, '127.0.0.1', () => {
      process.stdout.write(`Video Studio preview: http://127.0.0.1:${port}\n`);
      if (draftPreviewDirectory) process.stdout.write(`Draft preview: http://127.0.0.1:${port}/draft-preview\n`);
    });
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
