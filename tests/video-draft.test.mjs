import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';

import { createPreviewServer } from '../scripts/preview-editor.mjs';
import { findFFmpeg } from '../scripts/editor-export.mjs';

const run = promisify(execFile);

test('Scene Manager imports once and preserves saved names and source metadata', async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'First.', goal: 'Introduce', seconds: 1.01, background: '', manim: 'Draw', web: '' },
    { ending: 'Second.', goal: 'Explain', seconds: 2, background: 'Blue', manim: '', web: 'Labels' },
  ] }));
  const post = (path, body) => fetch(url + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  let draft = await (await post('/api/video-drafts', { content: 'First. Second.', inputType: 'script',
    preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 })).json();
  const path = '/api/video-drafts/' + draft.id;
  assert.equal((await post(path + '/open-editor', {})).status, 409);
  draft = await (await post(path + '/approve', { revision: draft.revision, script: draft.script })).json();
  draft = await (await post(path + '/scenes', { revision: draft.revision })).json();
  const opened = await Promise.all([post(path + '/open-editor', {}), post(path + '/open-editor', {})]);
  assert.equal(opened[0].status, 200);
  const project = await opened[0].json();
  assert.deepEqual(await opened[1].json(), project);
  assert.equal(project.scenes[0].durationFrames, 16);
  assert.equal(project.scenes[1].narration, ' Second.');
  assert.deepEqual(project.scenes[0].visualIds, []);
  assert.equal(project.scenes[1].source.directions.background, 'Blue');
  const save = (titles, revision = project.revision) =>
    post('/api/editor-projects/' + project.id, { revision, titles });
  assert.equal((await save([' ', 'Name'])).status, 400);
  const saved = await (await save(['Opening', 'Explanation'])).json();
  assert.equal((await save(['Stale', 'Stale'])).status, 409);
  draft = await (await post(path + '/approve', { revision: draft.revision, script: 'Changed.' })).json();
  assert.deepEqual(await (await post(path + '/open-editor', {})).json(), saved);
  assert.deepEqual(await (await fetch(url + '/api/editor-projects/' + project.id)).json(), saved);
  const visual = { id: 'visual-one', sceneId: saved.scenes[0].id, templateRef: { id: 'binary-tree', version: 1 },
    name: 'My tree', engine: 'web', mode: 'live', source: '<div>Tree</div>',
    x: 10, y: 20, width: 200, height: 150, scale: 1, rotation: 0, opacity: 1,
    startFrame: 0, durationFrames: 16, zIndex: 0, visible: true, locked: false };
  const saveVisuals = (visuals, revision) => post('/api/editor-projects/' + project.id,
    { revision, titles: ['Opening', 'Explanation'], visuals, references: ['binary-tree'] });
  const response = await saveVisuals([visual, { ...visual, id: 'visual-two', x: 120 }], saved.revision);
  assert.equal(response.status, 200);
  const placed = await response.json();
  assert.equal(placed.visuals.length, 2);
  assert.deepEqual(placed.scenes[0].visualIds, ['visual-one', 'visual-two']);
  assert.equal(placed.scenes[0].state, 'draft');
  assert.equal((await saveVisuals([{ ...visual, durationFrames: 0 }], placed.revision)).status, 400);
  assert.equal((await saveVisuals([{ ...visual, sceneId: 'missing' }], placed.revision)).status, 400);
  assert.equal((await saveVisuals([visual, visual], placed.revision)).status, 400);
  assert.equal((await saveVisuals([{ ...visual, startFrame: 15, durationFrames: 2 }], placed.revision)).status, 400);
  assert.equal((await saveVisuals([{ ...visual, opacity: 2 }], placed.revision)).status, 400);
  const reopened = await (await post(path + '/open-editor', {})).json();
  assert.deepEqual(reopened.visuals, placed.visuals);
  assert.deepEqual(reopened.references, ['binary-tree']);
});

async function serve(t, generateDraft, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'video-drafts-'));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const server = createPreviewServer({ videoDraftDirectory: directory, generateDraft, ...options }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((done) => {
    server.close(done);
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

function oneSecondWave(frequency = 0) {
  const wave = Buffer.alloc(44 + 16000);
  wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4);
  wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28);
  wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34);
  wave.write('data', 36); wave.writeUInt32LE(16000, 40);
  for (let index = 0; frequency && index < 8000; index++) {
    wave.writeInt16LE(Math.round(12000 * Math.sin(2 * Math.PI * frequency * index / 8000)), 44 + 2 * index);
  }
  return wave;
}

test('scene narration saves a playable take only for the matching draft revision', async (t) => {
  const wave = oneSecondWave();
  const voices = [{ id: 'kokoro', label: 'Kokoro', available: true }];
  let release;
  let started;
  const synthesizing = new Promise((resolve) => { started = resolve; });
  let attempts = 0;
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'First.', goal: 'First', seconds: 0.5, background: '', manim: '', web: '' },
    { ending: 'Second.', goal: 'Second', seconds: 2, background: '', manim: '', web: '' },
  ] }), { listNarrationVoices: async () => voices, synthesizeNarration: async ({ text, voice }) => {
    assert.equal(voice, 'kokoro');
    if (text === 'First.') return wave;
    assert.equal(text, ' Second.');
    if (++attempts === 1) return Buffer.from('malformed WAV');
    started();
    await new Promise((resolve) => { release = resolve; });
    return wave;
  } });
  const base = url + '/api/video-drafts';
  const post = (path, body) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  async function result(response) {
    assert.ok(response.ok, await response.clone().text());
    return response.json();
  }
  let draft = await result(await post('', { content: 'First. Second.', inputType: 'script',
    preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 }));
  const path = '/' + draft.id;
  const act = (action, body) => post(path + '/' + action, { revision: draft.revision, ...body });
  draft = await result(await act('approve', { script: draft.script }));
  draft = await result(await act('scenes'));
  draft = await result(await act('voice', { voice: 'kokoro' }));
  draft = await result(await act('narrate', { index: 0 }));
  const first = draft.scenes[0].take;
  assert.equal(first.seconds, 1);
  assert.equal(first.filename, 'scene-scene-1.wav');
  assert.deepEqual(Buffer.from(await (await fetch(url + first.url)).arrayBuffer()), wave);
  const range = await fetch(url + first.url, { headers: { Range: 'bytes=0-3' } });
  assert.equal(range.status, 206);
  assert.equal(await range.text(), 'RIFF');
  assert.equal((await act('narrate', { index: 1 })).status, 502);
  assert.deepEqual((await result(await fetch(base + path))).scenes[0].take, first);
  const inFlight = act('narrate', { index: 1 });
  await synthesizing;
  draft = await result(await act('approve', { script: 'Different script.' }));
  release();
  assert.equal((await inFlight).status, 409);
  assert.equal((await fetch(url + first.url)).status, 404);
});

test('video drafts generate scenes from the exact approved script and retain edits', async (t) => {
  const url = await serve(t, async (stage, draft) => {
    if (stage === 'research') return { direction: 'Show one lookup.', sources: [] };
    if (stage === 'script') return { script: 'First attempt.' };
    if (stage === 'regenerate-scene') return { ...draft.scene, web: 'Flash the selected key' };
    assert.equal(stage, 'scenes');
    assert.equal(draft.approvedScript, '  Café lookup. ');
    return { scenes: [{ ending: 'lookup.', goal: 'Explain lookup', seconds: 3,
      background: 'Plain', manim: 'Draw keys', web: 'Highlight one key' }] };
  });
  const base = url + '/api/video-drafts';
  const post = (path, body) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  async function success(response) {
    const result = await response.json();
    assert.ok(response.ok, JSON.stringify(result));
    return result;
  }
  let draft = await success(await post('', { content: 'Hash tables', inputType: 'topic',
    preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 }));
  const path = '/' + draft.id;
  const act = (action, fields = {}, revision = draft.revision) => post(path + '/' + action, { revision, ...fields });
  assert.equal((await act('scenes')).status, 409);
  draft = await success(await act('research'));
  assert.equal(draft.direction, 'Show one lookup.');
  draft = await success(await act('script', { direction: 'Show a lookup and collision.' }));
  assert.equal(draft.script, 'First attempt.');
  const stale = draft.revision;
  draft = await success(await act('approve', { script: '  Café lookup. ' }));
  assert.equal((await act('approve', { script: 'Stale overwrite' }, stale)).status, 409);
  draft = await success(await act('scenes'));
  assert.equal(draft.scenes[0].narration, draft.approvedScript);
  draft = await success(await act('scene', { index: 0, manim: 'Animate a collision',
    goal: 'Explain lookup', seconds: 4, background: 'Plain', web: 'Highlight one key' }));
  draft = await success(await act('regenerate-scene', { index: 0 }));
  const reopened = await success(await fetch(base + path));
  assert.deepEqual(reopened, draft);
  assert.equal(reopened.scenes[0].manim, 'Animate a collision');
  assert.equal(reopened.scenes[0].web, 'Flash the selected key');
  draft = await success(await act('approve', { script: 'New wording.' }));
  assert.deepEqual(draft.scenes, []);
});

test('legacy AI settings reopen with the signed-in Codex default', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'legacy-video-draft-'));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const id = '12345678-1234-1234-1234-123456789012';
  const legacy = {
    id, revision: 'saved', ai: { provider: 'openai', model: 'old-model' }, scenes: [], sources: [],
    script: 'Existing script', content: 'Existing brief',
  };
  await writeFile(join(directory, id + '.json'), JSON.stringify(legacy));
  const url = await serve(t, async (stage, input, selection) => {
    assert.deepEqual(selection, { provider: 'codex', model: '' });
    return { script: 'Codex draft.' };
  }, { videoDraftDirectory: directory, listAiModels: async () => [{ id: 'codex-test', label: 'Codex test' }] });
  const path = url + '/api/video-drafts/' + id;
  const reopened = await (await fetch(path)).json();
  assert.deepEqual(reopened.ai, { provider: 'codex', model: '' });
  assert.equal(reopened.script, legacy.script);
  assert.equal((await fetch(url + '/api/ai-models?provider=openai')).status, 400);
  const generated = await fetch(path + '/script', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision: reopened.revision, direction: '' }),
  });
  assert.equal(generated.status, 200, await generated.clone().text());
  assert.equal((await generated.json()).script, 'Codex draft.');
});

const chrome = process.env.VIDEO_STUDIO_CHROME;

test('Gallery creates independent visuals and persists selection edits and references', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Tree.', goal: 'Show tree', seconds: 4, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.ok(response.ok, await response.clone().text());
    return response.json();
  };
  let draft = await post('', { content: 'Tree.', inputType: 'script', preset: 'explainer',
    audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  await page.getByRole('button', { name: 'Gallery', exact: true }).waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Library tabs' }).getByRole('button').count(), 5);
  assert.equal(await page.getByRole('separator').count(), 3);
  const geometry = await page.evaluate(() => ({
    timeline: document.querySelector('.scene-editor-timeline').getBoundingClientRect().height,
    pageWidth: document.documentElement.scrollWidth, pageHeight: document.documentElement.scrollHeight,
    width: innerWidth, height: innerHeight,
  }));
  assert.ok(geometry.timeline >= geometry.height * .3 && geometry.timeline <= geometry.height * .4);
  assert.equal(geometry.pageWidth, geometry.width);
  assert.equal(geometry.pageHeight, geometry.height);
  assert.equal(await page.getByRole('button', { name: 'Export ↗', exact: true }).isDisabled(), true);
  await page.getByRole('button', { name: '+ Add Visual', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Create Manim', exact: true }).isDisabled(), true);
  await page.getByRole('button', { name: 'Choose from Gallery', exact: true }).click();
  await page.getByRole('button', { name: 'Scenes', exact: true }).click();
  await page.getByRole('button', { name: 'Library scene 1: Scene 1', exact: true }).click();
  await page.getByRole('button', { name: 'Assets', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Import assets', exact: true }).isDisabled(), true);
  await page.getByRole('button', { name: 'Audio Library', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Import audio', exact: true }).isDisabled(), true);
  await page.getByRole('button', { name: 'Collapse library', exact: true }).click();
  await page.getByRole('button', { name: 'Expand library', exact: true }).click();
  await page.getByRole('separator', { name: 'Library width', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('separator', { name: 'Library width', exact: true }).getAttribute('aria-valuenow'), '316');
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.getByRole('button', { name: 'Add Binary Tree', exact: true }).click();
  await page.locator('iframe[title="Binary Tree layer"][data-ready-frame="0"]').waitFor();
  const screenshot = await page.getByRole('button', { name: 'Select visual Binary Tree', exact: true }).screenshot();
  const corner = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(8, 8, 1, 1).data).slice(0, 3);
  }, screenshot.toString('base64'));
  assert.ok([[37, 44, 46], [52, 62, 64]].some((color) => color.every((value, index) => value === corner[index])),
    'Empty SVG pixels should show the canvas checkerboard, got ' + corner);
  await page.getByLabel('Visual name', { exact: true }).fill('Opening tree');
  await page.getByLabel('Position X', { exact: true }).fill('42');
  await page.getByRole('button', { name: 'Source Code', exact: true }).click();
  await page.getByRole('button', { name: 'Expand source editor', exact: true }).click();
  assert.match(await page.getByLabel('Expanded visual source', { exact: true }).inputValue(), /<svg/);
  await page.getByRole('button', { name: 'Close source editor', exact: true }).click();
  await page.getByRole('button', { name: 'Transform', exact: true }).click();
  await page.getByRole('button', { name: 'Add Binary Tree', exact: true }).click();
  assert.equal(await page.getByLabel('Visual name', { exact: true }).inputValue(), 'Binary Tree');
  const secondCanvas = page.getByRole('button', { name: 'Select visual Binary Tree', exact: true });
  const bounds = await secondCanvas.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 10, bounds.y + bounds.height / 2 + 10);
  await page.mouse.up();
  assert.notEqual(await page.getByLabel('Position X', { exact: true }).inputValue(), '60');
  await page.getByRole('button', { name: 'Timeline visual Opening tree', exact: true }).click();
  assert.equal(await page.getByLabel('Visual name', { exact: true }).inputValue(), 'Opening tree');
  await page.getByRole('button', { name: 'Project Visuals', exact: true }).click();
  await page.getByRole('button', { name: 'Select layer Opening tree', exact: true }).click();
  assert.equal(await page.getByLabel('Position X', { exact: true }).inputValue(), '42');
  await page.getByRole('button', { name: 'Locked Opening tree', exact: true }).click();
  assert.equal(await page.getByLabel('Position X', { exact: true }).isDisabled(), true);
  await page.getByRole('button', { name: 'Locked Opening tree', exact: true }).click();
  await page.getByRole('button', { name: 'Visible Opening tree', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Select visual Opening tree', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Visible Opening tree', exact: true }).click();
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.getByRole('button', { name: 'Reference Database', exact: true }).click();
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Project Visuals', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: /^Select layer / }).count(), 2);
  await page.getByRole('button', { name: 'Select layer Opening tree', exact: true }).click();
  assert.equal(await page.getByLabel('Position X', { exact: true }).inputValue(), '42');
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.equal(saved.visuals.length, 2);
  assert.deepEqual(saved.references, ['database']);
  assert.equal(saved.visuals[1].name, 'Binary Tree');
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.getByLabel('Search visuals', { exact: true }).fill('Counter');
  await page.getByRole('button', { name: 'Add Counter', exact: true }).click();
  await page.getByRole('button', { name: 'Next frame', exact: true }).click();
  await page.frameLocator('iframe[title="Counter layer"]').locator('output').filter({ hasText: /^1$/ }).waitFor();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(() => Number(document.querySelector('[aria-label="Project playhead"]').getAttribute('aria-valuenow')) >= 3);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  assert.ok(Number(await page.getByRole('slider', { name: 'Project playhead' }).getAttribute('aria-valuenow')) >= 3);
});
test('Scene Manager synchronizes selection, saves names and handles stale tabs', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'First.', goal: 'Introduce', seconds: 1, background: '', manim: '', web: '' },
    { ending: 'Second.', goal: 'Explain', seconds: 2, background: '', manim: '', web: '' },
  ] }));
  const post = (path, body) => fetch(url + '/api/video-drafts' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  let draft = await (await post('', { content: 'First. Second.', inputType: 'script', preset: 'explainer',
    audience: 'Beginners', language: 'English', duration: 60 })).json();
  const path = '/' + draft.id;
  draft = await (await post(path + '/approve', { revision: draft.revision, script: draft.script })).json();
  draft = await (await post(path + '/scenes', { revision: draft.revision })).json();
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url + '/new-video?draft=' + draft.id);
  await page.getByRole('button', { name: 'Open Editor', exact: true }).click();
  await page.getByRole('heading', { name: 'Scene inspector' }).waitFor();
  const second = await browser.newPage();
  await second.goto(page.url());
  await second.getByLabel('Scene name', { exact: true }).waitFor();
  await page.getByLabel('Scene name', { exact: true }).fill('Opening');
  await page.getByRole('button', { name: 'Timeline scene 2: Scene 2' }).click();
  assert.equal(await page.getByLabel('Scene name', { exact: true }).inputValue(), 'Scene 2');
  assert.equal(await page.getByRole('slider', { name: 'Project playhead' }).getAttribute('aria-valuenow'), '15');
  await page.getByRole('slider', { name: 'Project playhead' }).focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getByLabel('Scene name', { exact: true }).inputValue(), 'Opening');
  assert.equal(await page.getByLabel('Project timecode').textContent(), '00:00:14');
  await page.getByRole('button', { name: 'Next frame', exact: true }).click();
  assert.equal(await page.getByLabel('Scene name', { exact: true }).inputValue(), 'Scene 2');
  await page.getByRole('slider', { name: 'Project playhead' }).focus();
  await page.keyboard.press('Home');
  await page.getByRole('slider', { name: 'Timeline zoom' }).fill('2');
  assert.equal(await page.getByRole('slider', { name: 'Project playhead' }).getAttribute('aria-valuenow'), '0');
  await page.getByRole('button', { name: 'Timeline scene 1: Opening' }).click();
  assert.equal(await page.getByLabel('Scene name', { exact: true }).inputValue(), 'Opening');
  await page.route('**/api/editor-projects/*', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue());
  await page.getByRole('button', { name: 'Save project' }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByLabel('Scene name', { exact: true }).inputValue(), 'Opening');
  await page.unroute('**/api/editor-projects/*');
  await page.getByRole('button', { name: 'Save project' }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await second.getByLabel('Scene name', { exact: true }).fill('Stale name');
  await second.getByRole('button', { name: 'Save project' }).click();
  await second.getByRole('alert').filter({ hasText: /another tab/ }).waitFor();
  second.once('dialog', (dialog) => dialog.accept());
  await second.getByRole('button', { name: 'Reload saved project' }).click();
  await second.waitForFunction(() => document.querySelector('input[aria-invalid]')?.value === 'Opening');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('input[aria-invalid]')?.value === 'Opening');
  assert.equal(await page.getByLabel('Empty canvas for Opening').evaluate((element) =>
    Math.round(element.getBoundingClientRect().height / element.getBoundingClientRect().width * 100)), 178);
  await page.getByLabel('Scene name', { exact: true }).fill(' ');
  assert.equal(await page.getByRole('button', { name: 'Save project' }).isDisabled(), true);
  await page.getByLabel('Scene name', { exact: true }).fill('Opening');
  await page.getByRole('link', { name: 'Source draft' }).click();
  await page.getByRole('button', { name: 'Open Editor', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('input[aria-invalid]')?.value === 'Opening');
});
test('drafts persist the selected model and use it for generation', async (t) => {
  const selection = { provider: 'gemini', model: 'gemini-test-medium' };
  const models = [{ id: selection.model, label: 'Gemini test (Medium)' }];
  const url = await serve(t, async (stage, brief, ai) => {
    assert.deepEqual(ai, selection);
    assert.equal(stage, 'script');
    assert.equal(brief.content, 'Binary search');
    return { script: 'Split the range in half.' };
  }, { listAiModels: async (provider) => provider === 'gemini' ? models : [] });
  const catalog = await fetch(url + '/api/ai-models?provider=gemini');
  assert.equal(catalog.status, 200);
  assert.deepEqual(await catalog.json(), models);
  const base = url + '/api/video-drafts';
  const post = (path, body) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const created = await post('', { content: 'Binary search', inputType: 'topic', preset: 'explainer',
    audience: 'Beginners', language: 'English', duration: 60, ai: selection });
  assert.equal(created.status, 201);
  const draft = await created.json();
  assert.deepEqual(draft.ai, selection);
  const path = '/' + draft.id;
  assert.equal((await post(path + '/ai-settings',
    { revision: draft.revision, ai: { ...selection, model: 'unavailable' } })).status, 400);
  const updated = await post(path + '/script', { revision: draft.revision, direction: '' });
  assert.equal(updated.status, 200, await updated.clone().text());
  assert.equal((await updated.json()).script, 'Split the range in half.');
  assert.deepEqual((await (await fetch(base + path)).json()).ai, selection);
});
test('draft export requires saved previews and preserves the successful MP4 after a stale run', async (t) => {
  let begin;
  let release;
  const exporting = new Promise((resolve) => { begin = resolve; });
  let exports = 0;
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Ready.', goal: 'Explain', seconds: 1, background: '', manim: '', web: '' },
  ] }), {
    listNarrationVoices: async () => [{ id: 'kokoro', available: true }],
    synthesizeNarration: async () => oneSecondWave(),
    exportDraft: async ({ output, captionsOutput }) => {
      if (++exports === 2) {
        begin();
        await new Promise((resolve) => { release = resolve; });
      }
      if (exports === 4) throw new Error('Capture failed');
      await writeFile(output, `export ${exports}`);
      if (captionsOutput) await writeFile(captionsOutput, 'WEBVTT\n\n00:00:00.000 --> 00:00:00.500\nReady.\n');
    },
  });
  const post = (path, body) => fetch(url + '/api/video-drafts' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  let draft = await (await post('', { content: 'Ready.', inputType: 'script', preset: 'explainer',
    audience: 'Beginners', language: 'English', duration: 60 })).json();
  const path = '/' + draft.id;
  const act = (action, values) => post(path + '/' + action, { revision: draft.revision, index: 0, ...values });
  const save = async (action, values) => {
    const response = await act(action, values);
    assert.ok(response.ok, await response.clone().text());
    draft = await response.json();
  };
  await save('approve', { script: draft.script });
  await save('scenes');
  const missing = await act('export');
  assert.equal(missing.status, 422);
  assert.match((await missing.json()).error, /Scene 1.*narration.*preview/i);
  await save('voice', { voice: 'kokoro' });
  await save('narrate');
  await save('save-visuals', { sources: { backgroundColor: '#112233', background: '', manim: '', web: '' } });
  await save('render-visuals');
  await save('export');
  assert.equal(draft.export.captionsUrl, undefined);
  assert.equal(draft.export.revision, draft.revision);
  const overlapping = await act('captions', { cues: [
    { start_ms: 0, end_ms: 400, text: 'Ready' }, { start_ms: 399, end_ms: 500, text: 'Overlap' },
  ] });
  assert.equal(overlapping.status, 400);
  assert.match((await overlapping.json()).error, /overlap/i);
  const tooLong = await act('captions', { cues: [{ start_ms: 0, end_ms: 1001, text: 'Outside scene' }] });
  assert.equal(tooLong.status, 400);
  const cues = [{ start_ms: 0, end_ms: 500, text: 'Ready.' }];
  await save('captions', { cues });
  assert.deepEqual((await (await fetch(url + '/api/video-drafts' + path)).json()).scenes[0].captions, cues);
  const published = draft.export;
  assert.notEqual(published.revision, draft.revision);
  const inFlight = act('export');
  await exporting;
  await save('captions', { cues: [{ ...cues[0], end_ms: 600 }] });
  release();
  assert.equal((await inFlight).status, 409);
  assert.equal(await (await fetch(url + published.url)).text(), 'export 1');
  await save('render-visuals');
  await save('export');
  const captioned = draft.export;
  const track = await fetch(url + captioned.captionsUrl);
  assert.match(track.headers.get('content-type'), /^text\/vtt/);
  assert.match(await track.text(), /Ready\./);
  assert.equal((await act('export')).status, 500);
  assert.equal(await (await fetch(url + captioned.url)).text(), 'export 3');
  assert.equal((await fetch(url + captioned.captionsUrl)).status, 200);
});
const realManim = process.env.VIDEO_STUDIO_TEST_HOOK_WORKER === '1';
test('scene visual previews keep their source revision and reuse unchanged Manim', async (t) => {
  const sources = { backgroundColor: '#012345', background: '', manim: 'class DraftScene(Scene): pass',
    web: '<strong>Before</strong>' };
  let nativeRenders = 0;
  let start;
  let release;
  const started = new Promise((resolve) => { start = resolve; });
  const url = await serve(t, async (stage) => stage === 'visuals' ? sources : ({ scenes: [
    { ending: 'First.', goal: 'First', seconds: 1, background: '', manim: 'A dot', web: 'A title' },
  ] }), { checkDraftLayers: async () => {}, renderDraftManim: async ({ source, frames }) => {
    nativeRenders++;
    assert.equal(frames, 15);
    if (source === 'invalid') throw new Error('render failed');
    if (source === 'pending') {
      start();
      await new Promise((resolve) => { release = resolve; });
    }
    return Buffer.from('test native artifact');
  } });
  async function post(path, data) {
    return fetch(url + '/api/video-drafts' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
  }
  let draft = await (await post('', { content: 'First.', inputType: 'script', preset: 'explainer',
    audience: 'Beginners', language: 'English', duration: 60 })).json();
  const id = draft.id;
  const send = (action, fields) => post(`/${id}/${action}`, { revision: draft.revision, index: 0, ...fields });
  async function save(action, fields) {
    const response = await send(action, fields);
    assert.ok(response.ok, await response.clone().text());
    draft = await response.json();
  }
  await save('approve', { script: 'First.' });
  await save('scenes');
  await save('visuals');
  await save('render-visuals');
  const first = draft.scenes[0].preview;
  await save('save-visuals', { sources: { manim: sources.manim, web: '<strong>After</strong>' } });
  assert.equal(draft.scenes[0].visuals.sources.backgroundColor, '');
  assert.equal(draft.scenes[0].visuals.sources.background, '');
  assert.deepEqual(draft.scenes[0].preview, first);
  await save('render-visuals');
  const next = draft.scenes[0].preview;
  assert.equal(next.manimUrl, first.manimUrl);
  assert.equal(next.sources.web, '<strong>After</strong>');
  assert.notEqual(next.sourceRevision, first.sourceRevision);
  assert.equal(nativeRenders, 1);
  assert.equal(await (await fetch(url + next.manimUrl)).text(), 'test native artifact');
  await save('save-visuals', { sources: { ...sources, manim: 'invalid' } });
  assert.equal((await send('render-visuals')).status, 500);
  assert.deepEqual((await (await fetch(url + '/api/video-drafts/' + id)).json()).scenes[0].preview, next);
  await save('save-visuals', { sources: { ...sources, manim: 'pending' } });
  const pending = send('render-visuals');
  await started;
  await save('save-visuals', { sources: { ...sources, manim: 'new source' } });
  release();
  assert.equal((await pending).status, 409);
  assert.deepEqual((await (await fetch(url + '/api/video-drafts/' + id)).json()).scenes[0].preview, next);
});

test('New video takes pasted content through script approval and an editable scene plan', { skip: !chrome }, async (t) => {
  const web = '<output></output><div id="overlay" style="position:absolute;left:170px;top:310px;width:20px;height:20px"></div>' +
    '<script>window.drawFrame = (frame) => { document.querySelector("output").textContent = frame;' +
    'document.querySelector("#overlay").style.background = frame === 15 ? "#00ff00" : "#ff00ff"; };</script>';
  const url = await serve(t, async (stage, draft, ai) => {
    assert.deepEqual(ai, { provider: 'gemini', model: stage === 'visuals' ? 'gemini-test-second' : 'gemini-test-first' });
    if (stage === 'research') return { direction: 'Use a concrete example.',
      sources: [{ url: 'https://example.com/source', title: 'Example source' }] };
    if (stage === 'script') return { script: 'This is the draft.' };
    if (stage === 'visuals') return { backgroundColor: '#223344', background: '<div>Scene background</div>',
      manim: realManim ? 'from manim import *\nclass DraftScene(Scene):\n    def construct(self):\n        self.add(Circle(color=RED, fill_opacity=1))\n        self.wait(0.5)\n' : '',
      web };
    assert.equal(draft.approvedScript, 'Show the result. Explain it.');
    return { scenes: [
      { ending: 'result.', goal: 'Show a result', seconds: 0.5, background: 'Dark', manim: 'Draw it', web: '' },
      { ending: 'it.', goal: 'Explain the result', seconds: 1.5, background: 'Dark', manim: '', web: 'Add labels' },
    ] };
  }, {
    listAiModels: async (provider) => provider === 'gemini' ? [
      { id: 'gemini-test-first', label: 'Test first' }, { id: 'gemini-test-second', label: 'Test second' },
    ] : [],
    listNarrationVoices: async () => [{ id: 'kokoro', label: 'Kokoro', language: 'English', available: true }],
    synthesizeNarration: async ({ text }) => oneSecondWave(text.includes('Show') ? 440 : 880),
  });
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByRole('link', { name: 'New video' }).click();
  await page.getByLabel('Your content').fill('Explain a binary search.');
  await page.getByLabel('AI provider').selectOption('gemini');
  await page.getByRole('combobox', { name: 'AI model' }).selectOption('gemini-test-first');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await page.getByRole('button', { name: 'Research and suggest direction' }).click();
  await page.getByRole('link', { name: 'Example source' }).waitFor();
  await page.getByRole('button', { name: 'Generate script' }).click();
  await page.getByText('Script ready for review.').waitFor();
  const generateScenes = page.getByRole('button', { name: 'Generate scenes' });
  assert.equal(await generateScenes.isDisabled(), true);
  await page.getByLabel('Video script').fill('Show the result. Explain it.');
  await page.getByRole('button', { name: 'Approve script' }).click();
  await generateScenes.click();
  const scene = page.getByRole('group', { name: 'Scene 2' });
  await scene.getByLabel('Live web').fill('Animate the labels');
  await scene.getByRole('button', { name: 'Save scene 2' }).click();
  await page.getByText('Scene 2 saved.').waitFor();
  await page.getByLabel('Narration voice').selectOption('kokoro');
  await page.getByRole('button', { name: 'Generate narration for scene 1' }).click();
  await page.getByText('Narration 1.00 s · 0.50 s over estimate').waitFor();
  await page.getByRole('button', { name: 'Generate missing narration' }).click();
  await page.getByText('Scene narration ready.').waitFor();
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#draft-ai-model')?.value === 'gemini-test-first');
  await page.getByRole('combobox', { name: 'AI model' }).selectOption('gemini-test-second');
  await page.getByRole('button', { name: 'Save AI choice' }).click();
  await page.getByText('AI choice saved.').waitFor();
  await page.waitForFunction(() => document.querySelector('#narration-voice')?.value === 'kokoro');
  const audio = page.getByLabel('Scene 1 narration');
  await audio.evaluate(async (element) => {
    await element.play();
    element.pause();
  });
  assert.equal(await audio.evaluate((element) => element.duration), 1);
  assert.equal(await scene.getByRole('link', { name: 'Download WAV' }).getAttribute('download'), 'scene-scene-2.wav');
  assert.equal(await scene.getByLabel('Live web').inputValue(), 'Animate the labels');
  assert.equal(await page.getByRole('group', { name: 'Scene 1' }).getByLabel('Manim').inputValue(), 'Draw it');
  await page.getByText('Scene 1 visuals', { exact: true }).click();
  await page.getByRole('button', { name: 'Generate visual source' }).first().click();
  await page.getByText('Visual source ready for review.').waitFor();
  await page.getByRole('button', { name: 'Render scene preview' }).first().click();
  await page.getByText('Scene preview ready.').waitFor({ timeout: 25000 });
  const background = page.frameLocator('iframe[title="Background"]');
  const live = page.frameLocator('iframe[title="Live web"]');
  await background.getByText('Scene background').waitFor();
  assert.equal(await page.locator('.scene-preview-stage').first().evaluate((stage) =>
    getComputedStyle(stage).backgroundColor), 'rgba(0, 0, 0, 0)');
  await live.getByText('0', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Preview frame').getAttribute('max'), '14');
  await page.getByRole('button', { name: 'Play scene', exact: true }).click();
  await page.waitForFunction(() => {
    const audio = document.querySelector('.draft-scene-preview audio');
    return audio && !audio.paused && audio.currentTime > 0;
  });
  await page.getByRole('button', { name: 'Pause scene', exact: true }).click();
  await page.getByLabel('Preview frame').fill('10');
  await live.getByText('10', { exact: true }).waitFor();
  if (realManim) {
    await page.waitForFunction(() => {
      const video = document.querySelector('video[aria-label="Manim layer"]');
      return video?.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - 0.7) < 0.03;
    });
    const pixels = await page.getByLabel('Manim layer').evaluate((video) => {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      context.drawImage(video, 0, 0);
      return { corner: context.getImageData(4, 4, 1, 1).data[3],
        center: context.getImageData(180, 320, 1, 1).data[3] };
    });
    assert.deepEqual(pixels, { corner: 0, center: 255 });
  }
  await page.getByLabel('Preview frame').fill('3');
  await live.getByText('3', { exact: true }).waitFor();
  await page.getByLabel('Live web HTML').first().fill('<script>throw new Error("broken layer");</script>');
  await page.getByRole('button', { name: 'Save visual source' }).first().click();
  await page.getByText('Visual source saved.').waitFor();
  await page.getByRole('button', { name: 'Render scene preview' }).first().click();
  await page.getByText(/Live web layer failed.*broken layer/).waitFor();
  await page.getByText(/Earlier preview/).waitFor();
  await live.getByText('3', { exact: true }).waitFor();

  const exportButton = page.getByRole('button', { name: 'Export draft MP4' });
  assert.equal(await exportButton.isDisabled(), true);
  await page.getByText('Scene 2 needs a current visual preview.').waitFor();
  const firstScene = page.getByRole('group', { name: 'Scene 1' });
  await firstScene.getByLabel('Estimated seconds').fill('1.01');
  await firstScene.getByRole('button', { name: 'Save scene 1' }).click();
  await page.getByText('Scene 1 saved.').waitFor();
  await page.getByLabel('Live web HTML').first().fill(web);
  await page.getByRole('button', { name: 'Save visual source' }).first().click();
  await page.getByText('Visual source saved.').waitFor();
  await page.getByRole('button', { name: 'Render scene preview' }).first().click();
  await page.getByText('Scene preview ready.').waitFor();
  await page.getByText('Scene 2 visuals', { exact: true }).click();
  await page.getByLabel('Background color').nth(1).fill('#2244cc');
  await page.getByRole('button', { name: 'Save visual source' }).nth(1).click();
  await page.getByText('Visual source saved.').waitFor();
  await page.getByRole('button', { name: 'Render scene preview' }).nth(1).click();
  await page.getByText('Scene preview ready.').waitFor();
  const firstCaptions = page.locator('details').filter({ has: page.getByText('Scene 1 captions', { exact: true }) });
  const secondCaptions = page.locator('details').filter({ has: page.getByText('Scene 2 captions', { exact: true }) });
  await firstCaptions.locator('summary').click();
  await firstCaptions.getByRole('button', { name: 'Start from narration' }).click();
  await firstCaptions.getByRole('button', { name: 'Split cue' }).click();
  await firstCaptions.getByRole('group', { name: 'Cue 2' }).getByLabel('End (ms)').fill('1066');
  await firstCaptions.getByRole('button', { name: 'Save captions' }).click();
  await page.getByText('Scene 1 captions saved.').waitFor();
  await secondCaptions.locator('summary').click();
  await secondCaptions.getByRole('button', { name: 'Start from narration' }).click();
  await secondCaptions.getByRole('button', { name: 'Add cue' }).click();
  await secondCaptions.getByRole('group', { name: 'Cue 2' }).getByRole('button', { name: 'Remove cue' }).click();
  await secondCaptions.getByLabel('Caption text').fill('Explain <it> & why.');
  await secondCaptions.getByRole('button', { name: 'Save captions' }).click();
  await page.getByText('Scene 2 captions saved.').waitFor();
  await page.getByLabel('Preview frame').first().fill('15');
  await live.getByText('15', { exact: true }).waitFor();
  const previewColors = [];
  for (const stage of await page.locator('.scene-preview-stage').all()) {
    const screenshot = await stage.screenshot();
    previewColors.push(await page.evaluate(async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      return Array.from(context.getImageData(180, 320, 1, 1).data).slice(0, 3);
    }, screenshot.toString('base64')));
  }
  const exportResponse = page.waitForResponse((response) => response.url().endsWith('/export'), { timeout: 90000 });
  await exportButton.click();
  const exportResult = await exportResponse;
  assert.equal(exportResult.status(), 200, await exportResult.text());
  await page.getByText('Draft MP4 ready.').waitFor();
  const link = page.getByRole('link', { name: 'Download draft MP4' });
  const mp4 = new URL(await link.getAttribute('href'), url).href;
  const exported = page.getByLabel('Exported draft video');
  await exported.evaluate(async (video) => { await video.play(); video.pause(); });
  assert.ok(Math.abs(await exported.evaluate((video) => video.duration) - 39 / 15) < 0.000001);
  const captionsPath = await page.getByRole('link', { name: 'Download captions' }).getAttribute('href');
  const vtt = await (await page.request.get(new URL(captionsPath, url).href)).text();
  assert.match(vtt, /00:00:01\.067 --> 00:00:02\.067\nExplain &lt;it&gt; &amp; why\./);
  await exported.evaluate((video) => {
    video.textTracks[0].mode = 'showing';
    video.currentTime = 1.05;
  });
  await page.waitForFunction(() => document.querySelector('video[aria-label="Exported draft video"]')
    .textTracks[0].activeCues?.[0]?.text === 'result.');
  await exported.evaluate((video) => { video.currentTime = 1.08; });
  await page.waitForFunction(() => document.querySelector('video[aria-label="Exported draft video"]')
    .textTracks[0].activeCues?.[0]?.getCueAsHTML().textContent === 'Explain <it> & why.');
  await exported.evaluate((video) => { video.textTracks[0].mode = 'disabled'; });
  assert.equal(await exported.evaluate((video) => video.textTracks[0].mode), 'disabled');
  const [ffmpeg, ffprobe] = await findFFmpeg(process.cwd());
  const { stdout: metadata } = await run(ffprobe, ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,avg_frame_rate,nb_frames', '-of', 'json', mp4]);
  assert.deepEqual(JSON.parse(metadata).streams, [{ width: 360, height: 640, avg_frame_rate: '15/1', nb_frames: '39' }]);
  async function pixels(x, y) {
    const { stdout } = await run(ffmpeg, ['-v', 'error', '-i', mp4, '-vf',
      `select=eq(n\\,15)+eq(n\\,16),crop=2:2:${x}:${y},format=rgb24`, '-an',
      '-fps_mode', 'passthrough', '-threads:v', '1', '-f', 'rawvideo', 'pipe:1'],
    { encoding: 'buffer' });
    assert.equal(stdout.length, 24);
    return [Array.from(stdout.subarray(0, 3)), Array.from(stdout.subarray(12, 15))];
  }
  const near = (actual, expected) => actual.every((value, index) => Math.abs(value - expected[index]) < 15);
  const [first, second] = await pixels(180, 320);
  assert.ok(near(first, previewColors[0]), `first scene export ${first} versus preview ${previewColors[0]}`);
  assert.ok(near(second, previewColors[1]), `second scene export ${second} versus preview ${previewColors[1]}`);
  assert.ok(near(first, [0, 255, 0]), first.join(','));
  assert.ok(near(second, [34, 68, 204]), second.join(','));
  const [backgroundColor] = await pixels(300, 600);
  assert.ok(near(backgroundColor, [34, 51, 68]), backgroundColor.join(','));
  if (realManim) {
    const [native] = await pixels(194, 320);
    assert.ok(native[0] > 150 && native[0] > native[1] + 35, native.join(','));
  }
  const { stdout: pcm } = await run(ffmpeg, ['-v', 'error', '-i', mp4, '-vn',
    '-af', 'aresample=8000', '-f', 's16le', 'pipe:1'], { encoding: 'buffer' });
  function crossings(start) {
    let count = 0;
    for (let index = start + 1; index < start + 800; index++) {
      if ((pcm.readInt16LE(index * 2) >= 0) !== (pcm.readInt16LE((index - 1) * 2) >= 0)) count++;
    }
    return count;
  }
  assert.ok(Math.abs(crossings(2400) - 88) < 6);
  assert.ok(Math.abs(crossings(10400) - 176) < 6);
  await page.reload();
  await firstCaptions.locator('summary').click();
  assert.equal(await firstCaptions.getByRole('group', { name: 'Cue 2' }).getByLabel('End (ms)').inputValue(), '1066');
  await firstScene.getByLabel('Estimated seconds').fill('0.5');
  await firstScene.getByRole('button', { name: 'Save scene 1' }).click();
  await page.getByText(/Scene 1 captions: Cue 2 ends after the scene/).waitFor();
  assert.equal(await exportButton.isDisabled(), true);
  assert.equal((await page.request.get(new URL(captionsPath, url).href)).status(), 200);
});
