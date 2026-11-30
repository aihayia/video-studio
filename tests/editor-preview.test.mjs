import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';

import { createPreviewServer } from '../scripts/preview-editor.mjs';
import { ProjectError } from '../scripts/editor-project.mjs';

const run = promisify(execFile);
const pilotMediaDirectory = resolve(process.env.VIDEO_STUDIO_TEST_MEDIA ?? '.local-render/database-index');

async function serve(t, options) {
  const projectDirectory = await mkdtemp(join(tmpdir(), 'video-project-'));
  const server = createPreviewServer({ projectDirectory, mediaDirectory: pilotMediaDirectory, ...options })
    .listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((done) => {
    server.close(done);
    server.closeAllConnections();
  }));
  t.after(() => rm(projectDirectory, { recursive: true, force: true }));
  return `http://127.0.0.1:${server.address().port}`;
}

test('pilot metadata and video byte ranges are served locally', async (t) => {
  const url = await serve(t);
  const project = await (await fetch(`${url}/pilot`)).json();
  assert.equal(project.available, true);
  assert.equal(project.fps, 30);
  assert.equal(project.frameCount, 2700);
  assert.deepEqual(project.scenes.map(({ start, end }) => [start, end]), [[0, 5], [5, 20], [20, 40], [40, 65], [65, 85], [85, 90]]);
  const video = await fetch(`${url}/media/video`, { headers: { Range: 'bytes=4-7' } });
  assert.equal(video.status, 206);
  assert.match(video.headers.get('content-range'), /^bytes 4-7\/\d+$/);
  assert.equal(await video.text(), 'ftyp');
  const invalid = await fetch(`${url}/media/video`, { headers: { Range: 'bytes=99999999-' } });
  assert.equal(invalid.status, 416);
  assert.equal((await fetch(`${url}/.git/config`)).status, 404);
});

async function draftBundle(t) {
  const directory = await mkdtemp(join(tmpdir(), 'video-draft-preview-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await copyFile(join(pilotMediaDirectory, 'database-index-clean-preview.mp4'),
    join(directory, 'storyboard-preview-narrated.mp4'));
  await writeFile(join(directory, 'captions.vtt'),
    'WEBVTT\n\n00:00:05.000 --> 00:00:08.000\nDraft narration cue.\n');
  return directory;
}

test('draft review serves only the selected bundle and preserves the pilot', async (t) => {
  const draftPreviewDirectory = await draftBundle(t);
  const url = await serve(t, { draftPreviewDirectory });
  assert.equal((await fetch(url + '/draft-preview')).status, 200);
  const video = await fetch(url + '/draft-preview/video', { headers: { Range: 'bytes=4-7' } });
  assert.equal(video.status, 206);
  assert.equal(await video.text(), 'ftyp');
  const captions = await fetch(url + '/draft-preview/captions.vtt');
  assert.match(captions.headers.get('content-type'), /^text\/vtt/);
  assert.match(await captions.text(), /Draft narration cue/);
  assert.equal((await fetch(url + '/draft-preview/storyboard.json')).status, 404);
  assert.equal((await fetch(url + '/')).status, 200);
  assert.equal((await (await fetch(url + '/pilot')).json()).available, true);
  const unconfigured = await serve(t);
  for (const path of ['/draft-preview', '/draft-preview/video', '/draft-preview/captions.vtt']) {
    assert.equal((await fetch(unconfigured + path)).status, 404);
  }
});

test('draft review CLI identifies an incomplete bundle at startup', async (t) => {
  const directory = await draftBundle(t);
  const paths = [join(directory, 'captions.vtt'), join(directory, 'storyboard-preview-narrated.mp4')];
  for (const path of paths) {
    await rm(path);
    await assert.rejects(
      run(process.execPath, ['scripts/preview-editor.mjs', '--draft-preview', directory], { timeout: 5000 }),
      (error) => error.code === 1 && error.stderr.includes(path),
    );
    await writeFile(path, 'placeholder');
  }
});

test('subtitle revisions round-trip and reject stale or invalid edits', async (t) => {
  const url = await serve(t);
  const load = async () => (await fetch(`${url}/pilot`)).json();
  const save = (expectedRevision, subtitles) => fetch(`${url}/pilot/subtitles`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedRevision, subtitles }),
  });
  const initial = await load();
  assert.match(initial.revision, /^[0-9a-f]{64}$/);
  assert.equal(initial.subtitles.length, 30);
  const unchanged = await save(initial.revision, initial.subtitles);
  assert.equal(unchanged.status, 200);
  assert.equal((await unchanged.json()).revision, initial.revision);
  const updated = structuredClone(initial.subtitles);
  Object.assign(updated[0], { startMs: 200, endMs: 4000, text: 'Find order forty-two.' });
  const saved = await save(initial.revision, updated);
  assert.equal(saved.status, 200);
  const fresh = await load();
  assert.notEqual(fresh.revision, initial.revision);
  assert.deepEqual(fresh.subtitles[0], updated[0]);
  assert.equal((await save(initial.revision, initial.subtitles)).status, 409);
  for (const patch of [{ text: '  ' }, { startMs: 4100 }, { endMs: 5300 }, { startMs: -1 }, { endMs: 90001 }]) {
    const invalid = structuredClone(updated);
    Object.assign(invalid[0], patch);
    assert.equal((await save(fresh.revision, invalid)).status, 400);
    assert.equal((await load()).revision, fresh.revision);
  }
});

const chrome = process.env.VIDEO_STUDIO_CHROME;

test('draft review plays, seeks and toggles its caption track', { skip: !chrome }, async (t) => {
  const url = await serve(t, { draftPreviewDirectory: await draftBundle(t) });
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url + '/draft-preview');
  await page.getByRole('heading', { name: 'Draft preview' }).waitFor();
  assert.equal(await page.title(), 'Video Studio · Draft preview');
  const video = page.locator('video[controls]');
  await video.evaluate(async (element) => {
    await element.play();
    element.pause();
    element.currentTime = 6;
  });
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return !video.seeking && video.currentTime === 6;
  });
  await video.evaluate((element) => { element.textTracks[0].mode = 'showing'; });
  await page.waitForFunction(() => document.querySelector('video').textTracks[0].activeCues?.[0]?.text === 'Draft narration cue.');
  await video.evaluate((element) => { element.textTracks[0].mode = 'disabled'; });
  assert.equal(await video.evaluate((element) => element.textTracks[0].mode), 'disabled');
});

function wavTone(seconds) {
  const wav = Buffer.alloc(44 + 16000 * seconds);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  for (let sample = 0; sample < 8000 * seconds; sample++) {
    wav.writeInt16LE(Math.round(12000 * Math.sin(2 * Math.PI * 440 * sample / 8000)), 44 + sample * 2);
  }
  return wav;
}

test('Hook narration saves a fixed-duration take and restores the original', async (t) => {
  const mediaDirectory = await mkdtemp(join(tmpdir(), 'video-audio-padding-'));
  t.after(() => rm(mediaDirectory, { recursive: true, force: true }));
  const video = 'database-index-clean-preview.mp4';
  const captions = 'database-index-synthetic.vtt';
  await copyFile(join(pilotMediaDirectory, captions), join(mediaDirectory, captions));
  // Exercise decoded AAC overhang even with FFmpeg versions that trim packet padding.
  await run(await localFFmpeg(), ['-v', 'error', '-i', join(pilotMediaDirectory, video),
    '-c:v', 'copy', '-af', 'apad=pad_len=512', '-c:a', 'aac', join(mediaDirectory, video)]);
  const url = await serve(t, { mediaDirectory, renderHook: ({ cleanVideo, output }) => copyFile(cleanVideo, output) });
  const load = async () => (await fetch(`${url}/pilot`)).json();
  const save = (revision, body) => fetch(`${url}/pilot/hook-audio`, {
    method: body ? 'PUT' : 'DELETE',
    headers: { 'Content-Type': 'audio/wav', 'If-Match': `"${revision}"` }, body,
  });
  const picture = (expectedRevision, source) => fetch(`${url}/pilot/hook`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedRevision, source }),
  });
  const initial = await load();
  assert.equal((await save(initial.revision, Buffer.from('bad audio'))).status, 422);
  const tooLong = await save(initial.revision, wavTone(6));
  assert.equal(tooLong.status, 422);
  assert.match((await tooLong.json()).error, /at most 5 seconds/);
  assert.equal((await load()).revision, initial.revision);
  const response = await save(initial.revision, wavTone(1));
  assert.equal(response.status, 200, await response.clone().text());
  const edited = await load();
  assert.equal(edited.hookAudioReplacement, true);
  assert.notEqual(edited.revision, initial.revision);
  assert.deepEqual(edited.scenes, initial.scenes);
  assert.deepEqual(edited.subtitles, initial.subtitles);
  assert.equal((await fetch(url + edited.videoSource, { method: 'HEAD' })).status, 200);
  assert.equal((await save(initial.revision)).status, 409);
  assert.equal((await picture(edited.revision, '# use fixture picture')).status, 200);
  const combined = await load();
  assert.notEqual(combined.videoSource, edited.videoSource);
  assert.equal((await fetch(url + combined.videoSource, { method: 'HEAD' })).status, 200);
  assert.equal((await save(combined.revision)).status, 200);
  const pictureOnly = await load();
  assert.match(pictureOnly.videoSource, /^\/media\/hook\//);
  assert.equal((await save(pictureOnly.revision, wavTone(1))).status, 200);
  assert.equal((await picture((await load()).revision, null)).status, 200);
  const audioOnly = await load();
  assert.equal(audioOnly.hookAudioReplacement, true);
  assert.match(audioOnly.videoSource, /\/original\.mp4$/);
  assert.equal((await fetch(url + audioOnly.videoSource, { method: 'HEAD' })).status, 200);
  assert.equal((await save(audioOnly.revision)).status, 200);
  assert.equal((await load()).videoSource, initial.videoSource);
});

test('Hook narration agrees in browser preview and trimmed browser and CLI exports', { skip: !chrome }, async (t) => {
  const mediaDirectory = await mkdtemp(join(tmpdir(), 'video-audio-export-'));
  const projectDirectory = join(mediaDirectory, 'project');
  t.after(() => rm(mediaDirectory, { recursive: true, force: true }));
  for (const file of ['database-index-clean-preview.mp4', 'database-index-synthetic.vtt']) {
    await copyFile(join(pilotMediaDirectory, file), join(mediaDirectory, file));
  }
  const url = await serve(t, { mediaDirectory, projectDirectory });
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  const openHook = () => page.getByRole('button', { name: 'Hook', exact: true }).click();
  await openHook();
  await page.getByLabel(/WAV recording/).setInputFiles({ name: 'take.wav', mimeType: 'audio/wav', buffer: wavTone(1) });
  const savedAudio = page.waitForResponse((response) => response.url().endsWith('/pilot/hook-audio'));
  await page.getByRole('button', { name: 'Save narration' }).click();
  const saved = await savedAudio;
  assert.equal(saved.status(), 200, await saved.text());
  await page.getByText('Hook narration saved', { exact: true }).waitFor();
  await page.reload();
  await openHook();
  await page.getByRole('button', { name: 'Restore original narration' }).waitFor();
  await page.getByLabel('First source frame').fill('15');
  await page.getByRole('button', { name: 'Save trim' }).click();
  await page.getByText('Trim saved', { exact: true }).waitFor();
  const project = await (await fetch(`${url}/pilot`)).json();
  assert.equal(project.scenes[1].timelineStart, 135);
  const preview = await page.locator('video').evaluate((video) => video.currentSrc);
  assert.equal(preview, url + project.videoSource);
  const exported = page.waitForResponse((response) => response.url().endsWith('/pilot/export'), { timeout: 180_000 });
  await page.getByRole('button', { name: 'Export MP4' }).click();
  const result = await exported;
  assert.equal(result.status(), 201, await result.text());
  const download = page.getByRole('link', { name: 'Download MP4' });
  await download.waitFor({ timeout: 180_000 });
  const browserExport = new URL(await download.getAttribute('href'), url).href;
  const ffmpeg = await localFFmpeg();
  const ffprobe = process.env.VIDEO_STUDIO_FFPROBE ?? ffmpeg.replace(/ffmpeg\.exe$/, 'ffprobe.exe');
  const python = process.env.VIDEO_STUDIO_PYTHON ?? resolve('.local-render/venv/Scripts/python.exe');
  const { stdout } = await run(python, [
    '-B', '-m', 'scripts.render_pilot_captions', '--chrome', chrome, '--ffmpeg', ffmpeg, '--ffprobe', ffprobe,
    '--saved-project', join(projectDirectory, 'editor_project.json'), '--expect-revision', project.revision,
    '--output-directory', mediaDirectory, '--json-result',
  ], { timeout: 180_000 });
  const cliExport = join(mediaDirectory, 'exports', JSON.parse(stdout).bundle, 'database-index.mp4');
  async function samples(file, seconds) {
    const first = Math.round(seconds * 8000);
    const { stdout: pcm } = await run(ffmpeg, ['-v', 'error', '-i', file, '-vn', '-ac', '1',
      '-af', `aresample=8000,atrim=start_sample=${first}:end_sample=${first + 1600}`,
      '-f', 's16le', 'pipe:1'], { encoding: 'buffer' });
    assert.equal(pcm.length, 3200);
    return Array.from({ length: 1600 }, (_, index) => pcm.readInt16LE(index * 2));
  }
  const rms = (values) => Math.sqrt(values.reduce((sum, sample) => sum + sample ** 2, 0) / values.length);
  const original = join(mediaDirectory, 'database-index-clean-preview.mp4');
  const narration = await samples(original, 6);
  assert(rms(narration) > 100);
  for (const [label, file, offset] of [
    ['preview', preview, 0], ['browser export', browserExport, 0.5], ['CLI export', cliExport, 0.5],
  ]) {
    const tone = await samples(file, 0.6 - offset);
    assert(rms(tone) > 5000);
    assert(rms(await samples(file, 2 - offset)) < 30);
    const later = await samples(file, 6 - offset);
    const relativeError = rms(later.map((sample, index) => sample - narration[index])) / rms(narration);
    assert(relativeError < 0.12, `${label} later narration relative error: ${relativeError}`);
  }
});

test('Hook renders publish only against the requested revision and can be restored', async (t) => {
  let finishRender;
  let renderStarted;
  let fail = false;
  const url = await serve(t, {
    renderHook: async ({ cleanVideo, output }) => {
      if (fail) throw new ProjectError(422, 'The Hook must render exactly 5 seconds.');
      if (renderStarted) {
        await new Promise((resolve) => { finishRender = resolve; renderStarted(); });
      }
      await copyFile(cleanVideo, output);
    },
  });
  const load = async () => (await fetch(`${url}/pilot`)).json();
  const write = (route, body) => fetch(`${url}/pilot/${route}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const initial = await load();
  assert.equal((await fetch(`${url}/pilot/hook`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: 'http://other.local' },
    body: JSON.stringify({ expectedRevision: initial.revision, source: null }),
  })).status, 403);
  const original = await (await fetch(`${url}/pilot/hook`)).json();
  assert.match(original.source, /class Hook/);
  const source = original.source.replace('Find one order', 'Find an order');
  const saved = await write('hook', { expectedRevision: initial.revision, source });
  assert.equal(saved.status, 200);
  const edited = await load();
  assert.notEqual(edited.videoSource, initial.videoSource);
  assert.equal((await fetch(url + edited.videoSource, { headers: { Range: 'bytes=4-7' } })).status, 206);
  assert.equal((await (await fetch(`${url}/pilot/hook`)).json()).source, source);
  fail = true;
  assert.equal((await write('hook', { expectedRevision: edited.revision, source })).status, 422);
  assert.equal((await load()).revision, edited.revision);
  fail = false;

  const started = new Promise((resolve) => { renderStarted = resolve; });
  const rendering = write('hook', { expectedRevision: edited.revision, source });
  await started;
  assert.equal((await write('trim', { expectedRevision: edited.revision, sceneIndex: 0, inFrame: 1, outFrame: 150 })).status, 200);
  finishRender();
  assert.equal((await rendering).status, 409);
  const newer = await load();
  assert.equal(newer.videoSource, edited.videoSource);
  assert.equal((await write('hook', { expectedRevision: newer.revision, source: null })).status, 200);
  const restored = await load();
  assert.equal(restored.videoSource, initial.videoSource);
  assert.equal(restored.scenes[0].inFrame, 1);
});

test('picture keyframes survive trim, reject stale saves, and reset', async (t) => {
  const url = await serve(t);
  const load = async () => (await fetch(`${url}/pilot`)).json();
  const put = (route, expectedRevision, data) => fetch(`${url}/pilot/${route}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedRevision, sceneIndex: 0, ...data }),
  });
  const initial = await load();
  const keyframes = [{ frame: 10, x: 0, y: 0, scale: 1 }, { frame: 70, x: 120, y: -60, scale: 2 }];
  assert.equal((await put('framing', initial.revision, { keyframes })).status, 200);
  const saved = await load();
  assert.deepEqual(saved.scenes[0].keyframes, keyframes);
  assert.equal((await put('framing', initial.revision, { keyframes: null })).status, 409);
  assert.equal((await put('framing', saved.revision, { keyframes: [keyframes[0], keyframes[0]] })).status, 400);
  assert.equal((await put('trim', saved.revision, { inFrame: 40, outFrame: 150 })).status, 200);
  const trimmed = await load();
  assert.deepEqual(trimmed.scenes[0].keyframes, keyframes);
  assert.equal((await put('framing', trimmed.revision, { keyframes: null })).status, 200);
  assert.equal((await load()).scenes[0].keyframes, undefined);
});

async function localFFmpeg() {
  if (process.env.VIDEO_STUDIO_FFMPEG) return process.env.VIDEO_STUDIO_FFMPEG;
  const installs = await readdir('.local-render/ffmpeg', { withFileTypes: true });
  return resolve('.local-render/ffmpeg', installs.find((entry) => entry.isDirectory()).name, 'bin/ffmpeg.exe');
}

test('browser renders the Hook in Docker and exports the saved picture', {
  skip: !chrome || process.env.VIDEO_STUDIO_TEST_HOOK_WORKER !== '1',
}, async (t) => {
  const mediaDirectory = await mkdtemp(join(tmpdir(), 'video-hook-'));
  t.after(() => rm(mediaDirectory, { recursive: true, force: true }));
  for (const file of ['database-index-clean-preview.mp4', 'database-index-synthetic.vtt']) {
    await copyFile(join(pilotMediaDirectory, file), join(mediaDirectory, file));
  }
  const url = await serve(t, { mediaDirectory });
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  const openHook = () => page.getByRole('button', { name: 'Hook', exact: true }).click();
  await openHook();
  const editor = page.getByLabel('Manim source');
  await editor.waitFor();
  const original = await editor.inputValue();
  const edited = original.replace('config.background_color = BACKGROUND', "config.background_color = '#ff0000'");
  const render = page.getByRole('button', { name: 'Render and save Hook' });
  const submit = async (source) => {
    await editor.fill(source);
    const response = page.waitForResponse((res) => res.url().endsWith('/pilot/hook') && res.request().method() === 'PUT',
      { timeout: 240_000 });
    await render.click();
    return response;
  };
  const result = await submit(edited);
  assert.equal(result.status(), 200, await result.text());
  const saved = await result.json();
  await page.getByText('Hook rendered and saved', { exact: true }).waitFor();
  await page.reload();
  await openHook();
  await editor.waitFor();
  assert.equal(await editor.inputValue(), edited);
  const invalid = await submit(edited + '\nraise RuntimeError("intentional test failure")\n');
  assert.equal(invalid.status(), 422);
  assert.match(await invalid.text(), /intentional test failure/);
  await page.getByRole('button', { name: 'Table scan', exact: true }).click();
  await openHook();
  assert.match(await editor.inputValue(), /intentional test failure/);
  assert.equal(await page.locator('video').getAttribute('src'), saved.videoSource);
  const wrongLength = await submit(edited.replace('self.wait_until_time(5)', 'self.wait_until_time(4)'));
  assert.equal(wrongLength.status(), 422, await wrongLength.text());
  assert.match(await wrongLength.text(), /5 seconds/);

  const preview = join(mediaDirectory, 'preview.mp4');
  await writeFile(preview, Buffer.from(await (await fetch(url + saved.videoSource)).arrayBuffer()));
  await page.getByRole('button', { name: 'Export MP4' }).click();
  const download = page.getByRole('link', { name: 'Download MP4' });
  await download.waitFor({ timeout: 120_000 });
  const rendered = join(mediaDirectory, (await download.getAttribute('href')).slice(1));
  const clean = join(mediaDirectory, 'database-index-clean-preview.mp4');
  const ffmpeg = await localFFmpeg();
  const sample = async (file, seconds) => (await run(ffmpeg, [
    '-v', 'error', '-ss', String(seconds), '-i', file, '-frames:v', '1',
    '-vf', 'crop=1080:960:0:0,scale=54:48,format=rgb24', '-f', 'rawvideo', 'pipe:1',
  ], { encoding: 'buffer' })).stdout;
  const difference = (actual, expected) => {
    assert.equal(actual.length, 54 * 48 * 3);
    assert.equal(expected.length, actual.length);
    return actual.reduce((sum, pixel, index) => sum + Math.abs(pixel - expected[index]), 0) / actual.length;
  };
  for (const seconds of [0, 2, 4.96, 5, 7]) {
    const [shown, exported, baseline] = await Promise.all([sample(preview, seconds), sample(rendered, seconds), sample(clean, seconds)]);
    assert(difference(shown, exported) < 2, `Preview and export differ at ${seconds}s`);
    if (seconds < 5) assert(difference(shown, baseline) > 30, `The Hook did not change at ${seconds}s`);
    else assert(difference(shown, baseline) < 2, `The original picture shifted at ${seconds}s`);
  }
  const audioHash = async (file) => (await run(ffmpeg, [
    '-v', 'error', '-i', file, '-map', '0:a:0', '-c', 'copy', '-f', 'hash', 'pipe:1',
  ])).stdout;
  assert.equal(await audioHash(preview), await audioHash(clean));
  assert.equal(await audioHash(rendered), await audioHash(clean));
  await page.getByRole('button', { name: 'Restore original Hook' }).click();
  await page.getByText('Original Hook restored', { exact: true }).waitFor();
  assert.equal(await page.locator('video').getAttribute('src'), '/media/video');
});

test('framing agrees at saved and interpolated frames after trimming', { skip: !chrome }, async (t) => {
  const mediaDirectory = await mkdtemp(join(tmpdir(), 'video-framing-'));
  t.after(() => rm(mediaDirectory, { recursive: true, force: true }));
  for (const file of ['database-index-clean-preview.mp4', 'database-index-synthetic.vtt']) {
    await copyFile(join(pilotMediaDirectory, file), join(mediaDirectory, file));
  }
  const url = await serve(t, { mediaDirectory });
  const load = async () => (await fetch(`${url}/pilot`)).json();
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByRole('button', { name: 'Hook', exact: true }).click();
  await page.getByRole('button', { name: 'Add keyframes' }).click();
  const first = page.getByRole('group', { name: 'Keyframe 1' });
  const last = page.getByRole('group', { name: 'Keyframe 2' });
  await first.getByLabel('Source frame').fill('10');
  await last.getByLabel('Source frame').fill('14');
  await last.getByLabel('X offset (px)').fill('200');
  await last.getByLabel('Y offset (px)').fill('-100');
  await last.getByLabel('Scale').fill('0.5');
  await page.getByRole('button', { name: 'Save framing' }).click();
  await page.getByText('Framing saved', { exact: true }).waitFor();
  async function trim(sceneIndex, inFrame, outFrame) {
    const { revision: expectedRevision } = await load();
    const response = await fetch(`${url}/pilot/trim`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedRevision, sceneIndex, inFrame, outFrame }),
    });
    assert.equal(response.status, 200);
  }
  await trim(0, 9, 16);
  const initial = await load();
  for (const [index, scene] of initial.scenes.entries()) {
    if (index) await trim(index, scene.startFrame, scene.startFrame + 2);
  }
  await page.reload();
  await page.getByRole('button', { name: 'Hook', exact: true }).click();
  assert.equal(await last.getByLabel('Scale').inputValue(), '0.5');
  const slider = page.getByRole('slider', { name: 'Timeline position' });
  const samples = [[0, 9, 0, 0, 1], [1, 10, 0, 0, 1], [3, 12, 100, -50, 0.75],
    [5, 14, 200, -100, 0.5], [6, 15, 200, -100, 0.5]];
  for (const [edited, , x, y, scale] of samples) {
    await slider.fill(String(edited));
    await page.waitForFunction((frame) => Number(document.querySelector('#frame').textContent) === frame, edited);
    const transform = await page.locator('video').evaluate((video) => {
      const matrix = new DOMMatrix(getComputedStyle(video).transform);
      const { width, height } = video.getBoundingClientRect();
      return [matrix.e * matrix.a / width * 1080, matrix.f * matrix.d / height * 1920, matrix.a];
    });
    [x, y, scale].forEach((expected, index) => assert(Math.abs(transform[index] - expected) < 0.05,
      `Frame ${edited}: expected ${[x, y, scale]}, received ${transform}`));
  }
  await page.getByRole('button', { name: 'Export MP4' }).click();
  const download = page.getByRole('link', { name: 'Download MP4' });
  await download.waitFor({ timeout: 120_000 });
  const rendered = join(mediaDirectory, (await download.getAttribute('href')).slice(1));
  const clean = join(mediaDirectory, 'database-index-clean-preview.mp4');
  const ffmpeg = await localFFmpeg();
  const sample = async (file, frame, filter = '') => (await run(ffmpeg, [
    '-v', 'error', '-ss', (Math.max(0, frame - 0.01) / 30).toFixed(6), '-i', file,
    '-frames:v', '1', '-vf', filter + 'crop=1080:960:0:0,scale=54:48,format=gray',
    '-f', 'rawvideo', 'pipe:1',
  ], { encoding: 'buffer' })).stdout;
  for (const [edited, source, x, y, scale] of samples) {
    const reference = `scale=${1080 * scale}:${1920 * scale},pad=1080:1920:(ow-iw)/2+${x}:(oh-ih)/2+${y},`;
    const [actual, expected] = await Promise.all([sample(rendered, edited), sample(clean, source, reference)]);
    assert.equal(actual.length, 54 * 48);
    const difference = actual.reduce((sum, pixel, index) => sum + Math.abs(pixel - expected[index]), 0) / actual.length;
    assert(difference < 2, `Framing differs at output frame ${edited} by ${difference}`);
  }
  await trim(0, 12, 16);
  await page.reload();
  await page.getByRole('button', { name: 'Hook', exact: true }).click();
  assert.equal(await first.getByLabel('Source frame').inputValue(), '10');
  await page.getByRole('button', { name: 'Reset framing' }).click();
  await page.getByRole('button', { name: 'Save framing' }).click();
  await page.getByText('Framing saved', { exact: true }).waitFor();
  assert.equal((await load()).scenes[0].keyframes, undefined);
});

test('export diagnoses invalid saved inputs before producing a bundle', { skip: !chrome }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'video-preflight-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await copyFile(join(pilotMediaDirectory, 'database-index-synthetic.vtt'),
    join(directory, 'database-index-synthetic.vtt'));
  const cleanVideo = join(directory, 'database-index-clean-preview.mp4');
  await writeFile(cleanVideo, 'Invalid media');
  const url = await serve(t, { projectDirectory: directory, mediaDirectory: directory });
  const project = await (await fetch(`${url}/pilot`)).json();
  const savedFile = join(directory, 'editor_project.json');
  const original = JSON.parse(await readFile(savedFile, 'utf8'));
  const exportSaved = (revision) => fetch(`${url}/pilot/export`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision }),
  });
  const invalidTrim = structuredClone(original);
  invalidTrim.scenes[1].inFrame = 0;
  await writeFile(savedFile, JSON.stringify(invalidTrim));
  let response = await exportSaved(project.revision);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /Table scan/);
  const invalidCue = structuredClone(original);
  invalidCue.subtitles[1].startMs = 0;
  await writeFile(savedFile, JSON.stringify(invalidCue));
  const saved = await (await fetch(`${url}/pilot`)).json();
  response = await exportSaved(saved.revision);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /Subtitle 2.*overlapping/);
  await writeFile(savedFile, JSON.stringify(original));
  const restored = await (await fetch(`${url}/pilot`)).json();
  response = await exportSaved(restored.revision);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /database-index-clean-preview\.mp4.*unreadable/);
  await writeFile(cleanVideo, '');
  response = await exportSaved(restored.revision);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /database-index-clean-preview\.mp4.*empty/);
  const ffmpeg = await localFFmpeg();
  const source = join(pilotMediaDirectory, 'database-index-clean-preview.mp4');
  await run(ffmpeg, ['-v', 'error', '-y', '-i', source, '-t', '1', '-an', '-c:v', 'copy', cleanVideo]);
  response = await exportSaved(restored.revision);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /database-index-clean-preview\.mp4.*missing its narration stream/);
  await run(ffmpeg, ['-v', 'error', '-y', '-i', source, '-t', '1', '-c', 'copy', cleanVideo]);
  response = await exportSaved(restored.revision);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /database-index-clean-preview\.mp4.*picture must span/);
  await rm(cleanVideo);
  response = await exportSaved(restored.revision);
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /database-index-clean-preview\.mp4.*missing/);
  assert(!(await readdir(directory)).includes('exports'));
});

test('scene trims persist and reject invalid ranges and stale revisions', async (t) => {
  const url = await serve(t);
  const load = async () => (await fetch(`${url}/pilot`)).json();
  const save = (expectedRevision, inFrame, outFrame) => fetch(`${url}/pilot/trim`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedRevision, sceneIndex: 1, inFrame, outFrame }),
  });
  const initial = await load();
  assert.equal((await save(initial.revision, 149, 570)).status, 400);
  assert.equal((await save(initial.revision, 180, 180)).status, 400);
  assert.equal((await save(initial.revision, 180, 570)).status, 200);
  const saved = await load();
  assert.equal(saved.frameCount, 2640);
  assert.equal(saved.scenes[1].start, 5);
  assert.equal(saved.scenes[2].start, 18);
  assert.deepEqual(saved.subtitles, initial.subtitles);
  assert.equal((await save(initial.revision, 150, 600)).status, 409);
  assert.equal((await save(saved.revision, 150, 600)).status, 200);
  assert.equal((await load()).frameCount, 2700);
});

test('browser exports the saved revision and serves only the bundle downloads', { skip: !chrome }, async (t) => {
  const mediaDirectory = await mkdtemp(join(tmpdir(), 'video-export-'));
  t.after(() => rm(mediaDirectory, { recursive: true, force: true }));
  for (const file of ['database-index-clean-preview.mp4', 'database-index-synthetic.vtt']) {
    await copyFile(join(pilotMediaDirectory, file), join(mediaDirectory, file));
  }
  const url = await serve(t, { mediaDirectory });
  await fetch(`${url}/pilot`);
  const stale = await fetch(`${url}/pilot/export`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: 'stale' }),
  });
  assert.equal(stale.status, 409);
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByRole('button', { name: /How does a database find/ }).click();
  await page.getByLabel('Subtitle text').fill('Where is order forty-two?');
  const exportButton = page.getByRole('button', { name: 'Export MP4' });
  assert(await exportButton.isDisabled());
  await page.getByRole('button', { name: 'Save subtitles' }).click();
  await page.getByText('Subtitles saved', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Table scan', exact: true }).click();
  await page.getByLabel('First source frame').fill('181');
  await page.getByLabel('First excluded source frame').fill('570');
  assert(await exportButton.isDisabled());
  await page.getByRole('button', { name: 'Save trim' }).click();
  await page.getByText('Trim saved', { exact: true }).waitFor();
  await page.reload();
  const slider = page.getByRole('slider', { name: 'Timeline position' });
  for (const [edited, source] of [[149, 149], [150, 181], [538, 569], [539, 600]]) {
    await slider.fill(String(edited));
    await page.waitForFunction((frame) => {
      const video = document.querySelector('video');
      return !video.seeking && Math.floor(video.currentTime * 30) === frame;
    }, source);
  }
  await slider.fill('145');
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return !video.seeking && Math.floor(video.currentTime * 30) === 145;
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(() => Number(document.querySelector('#frame').textContent) >= 153);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const project = await (await fetch(`${url}/pilot`)).json();
  assert.equal(project.frameCount, 2639);
  await exportButton.click();
  await page.getByText('Exporting saved revision…', { exact: true }).waitFor();
  const concurrent = await fetch(`${url}/pilot/export`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision: project.revision }),
  });
  assert.equal(concurrent.status, 409);
  const video = page.getByRole('link', { name: 'Download MP4' });
  await video.waitFor({ timeout: 120_000 });
  const videoUrl = new URL(await video.getAttribute('href'), url);
  assert.match(videoUrl.pathname, new RegExp(`/exports/${project.revision.slice(0, 12)}-[a-f0-9]{8}/database-index\\.mp4$`));
  const download = await fetch(videoUrl, { headers: { Range: 'bytes=4-7' } });
  assert.equal(download.status, 206);
  assert.equal(await download.text(), 'ftyp');
  assert.match(download.headers.get('content-disposition'), /attachment/);
  const captions = await page.getByRole('link', { name: 'Download WebVTT' }).getAttribute('href');
  const vtt = await (await fetch(new URL(captions, url))).text();
  assert.match(vtt, /^WEBVTT\r?\n/);
  assert.match(vtt, /Where is order forty-two\?/);
  assert.match(vtt, /00:00:05\.000 --> 00:00:07\.496\r?\nSay we want the total/);
  assert.match(vtt, /00:00:18\.076 --> 00:00:20\.176\r?\nA B-tree index/);
  const ffmpeg = await localFFmpeg();
  const rendered = join(mediaDirectory, videoUrl.pathname.slice(1));
  const clean = join(mediaDirectory, 'database-index-clean-preview.mp4');
  const frameAt = async (file, frame) => (await run(ffmpeg, [
    '-v', 'error', '-ss', (Math.max(0, frame - 0.01) / 30).toFixed(6), '-i', file, '-frames:v', '1',
    '-vf', 'crop=iw:ih/2:0:0,scale=54:48,format=gray', '-f', 'rawvideo', 'pipe:1',
  ], { encoding: 'buffer' })).stdout;
  for (const [edited, source] of [[149, 149], [150, 181], [538, 569], [539, 600]]) {
    const [actual, expected] = await Promise.all([frameAt(rendered, edited), frameAt(clean, source)]);
    assert.equal(actual.length, 54 * 48);
    const averageDifference = actual.reduce((sum, pixel, index) => sum + Math.abs(pixel - expected[index]), 0) / actual.length;
    assert(averageDifference < 2, `Frame ${edited} differs from source frame ${source} by ${averageDifference}`);
  }
  const audioAt = async (file, seconds) => (await run(ffmpeg, [
    '-v', 'error', '-ss', seconds.toFixed(6), '-i', file, '-t', '0.3',
    '-vn', '-ar', '48000', '-ac', '1', '-f', 's16le', 'pipe:1',
  ], { encoding: 'buffer' })).stdout;
  const [cutAudio, sourceAudio] = await Promise.all([audioAt(rendered, 7 - 31 / 30), audioAt(clean, 7)]);
  assert.equal(cutAudio.length, sourceAudio.length);
  let product = 0;
  let cutEnergy = 0;
  let sourceEnergy = 0;
  for (let offset = 0; offset < cutAudio.length; offset += 2) {
    const cut = cutAudio.readInt16LE(offset);
    const source = sourceAudio.readInt16LE(offset);
    product += cut * source;
    cutEnergy += cut * cut;
    sourceEnergy += source * source;
  }
  assert(product / Math.sqrt(cutEnergy * sourceEnergy) > 0.95);
  assert.equal((await fetch(new URL('export.json', videoUrl))).status, 404);
});

test('caption edits preview immediately, persist on reload, and stay in a stale tab', { skip: !chrome }, async (t) => {
  const url = await serve(t);
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const first = await browser.newPage();
  const second = await browser.newPage();
  for (const page of [first, second]) {
    page.setDefaultTimeout(5000);
    await page.goto(url);
    await page.getByRole('button', { name: /How does a database find/ }).click();
  }
  await first.getByLabel('Subtitle text').fill('One order in a large table.');
  assert.equal(await first.locator('#preview-caption').textContent(), 'One order in a large table.');
  await first.getByLabel('Start (s)').fill('0.200');
  await first.getByRole('slider', { name: 'Timeline position' }).fill('5');
  assert.equal(await first.locator('#preview-caption').isHidden(), true);
  await first.getByRole('slider', { name: 'Timeline position' }).fill('6');
  assert.equal(await first.locator('#preview-caption').textContent(), 'One order in a large table.');
  await first.getByRole('button', { name: 'Save subtitles' }).click();
  await first.getByText('Subtitles saved', { exact: true }).waitFor();
  await second.getByLabel('Subtitle text').fill('Conflicting local draft');
  await second.getByRole('button', { name: 'Save subtitles' }).click();
  await second.getByRole('button', { name: 'Reload saved subtitles' }).waitFor();
  assert.equal(await second.getByLabel('Subtitle text').inputValue(), 'Conflicting local draft');
  await first.reload();
  await first.getByRole('button', { name: /One order in a large table/ }).click();
  assert.equal(await first.getByLabel('Start (s)').inputValue(), '0.200');
  await second.getByRole('button', { name: 'Reload saved subtitles' }).click();
  await second.getByRole('button', { name: /One order in a large table/ }).waitFor();
});

test('browser plays, navigates scenes and captions, and steps across a frame boundary', { skip: !chrome }, async (t) => {
  const url = await serve(t);
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.15);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  for (const [scene, seconds] of [['Hook', 0], ['Table scan', 5], ['Ordered keys', 20], ['Cost', 65], ['Trade-off', 85]]) {
    await page.getByRole('button', { name: scene, exact: true }).click();
    await page.waitForFunction((expected) => {
      const video = document.querySelector('video');
      return !video.seeking && Math.floor(video.currentTime * 30) === expected;
    }, seconds * 30);
    assert.equal(await page.locator('#scene-name').textContent(), scene);
  }
  await page.getByRole('button', { name: 'Index lookup', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('#frame').textContent === '1200');
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return !video.seeking && Math.floor(video.currentTime * 30) === 1200;
  });
  assert.equal(await page.locator('#scene-name').textContent(), 'Index lookup');
  await page.getByRole('button', { name: 'Previous frame' }).click();
  assert.equal(await page.locator('#frame').textContent(), '1199');
  assert.equal(await page.locator('#scene-name').textContent(), 'Ordered keys');
  await page.locator('#stage').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#frame').textContent(), '1200');
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
  await page.getByRole('button', { name: /follow the middle branch/ }).click();
  assert.equal(await page.locator('#active-caption').textContent(), 'so follow the middle branch.');
  await page.getByRole('slider', { name: 'Timeline position' }).fill('2699');
  assert.equal(await page.locator('#frame').textContent(), '2699');
  await page.getByRole('button', { name: 'Next frame' }).click();
  assert.equal(await page.locator('#frame').textContent(), '2699');
  const videoFits = () => {
    const video = document.querySelector('video').getBoundingClientRect();
    const stage = document.querySelector('#stage').getBoundingClientRect();
    return video.top >= stage.top && video.bottom <= stage.bottom && Math.abs(video.width / video.height - 9 / 16) < 0.01;
  };
  assert(await page.evaluate(videoFits));
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert(await page.evaluate(videoFits));
});

test('a missing export leaves the preview readable with disabled transport', { skip: !chrome }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'video-preview-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const url = await serve(t, { mediaDirectory: directory });
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByText('Pilot export missing', { exact: true }).waitFor();
  assert(await page.getByRole('button', { name: 'Play', exact: true }).isDisabled());
  assert.equal((await fetch(`${url}/media/video`)).status, 404);
});
