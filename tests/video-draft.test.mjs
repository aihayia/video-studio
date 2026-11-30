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
  assert.equal(project.schemaVersion, 3);
  assert.equal(project.scenes[0].visualIds, undefined);
  assert.equal(project.scenes[1].source.directions.background, 'Blue');
  const save = (titles, revision = project.revision) =>
    post('/api/editor-projects/' + project.id, { revision, titles });
  assert.equal((await save([' ', 'Name'])).status, 400);
  const saved = await (await save(['Opening', 'Explanation'])).json();
  assert.equal((await save(['Stale', 'Stale'])).status, 409);
  draft = await (await post(path + '/approve', { revision: draft.revision, script: 'Changed.' })).json();
  assert.deepEqual(await (await post(path + '/open-editor', {})).json(), saved);
  assert.deepEqual(await (await fetch(url + '/api/editor-projects/' + project.id)).json(), saved);
  const visual = { id: 'visual-one', trackId: saved.tracks[0].id, sourceInFrame: 0, templateRef: { id: 'binary-tree', version: 1 },
    name: 'My tree', engine: 'web', mode: 'live', source: '<div>Tree</div>',
    x: 10, y: 20, width: 200, height: 150, scale: 1, rotation: 0, opacity: 1,
    startFrame: 0, durationFrames: 16, zIndex: 0, visible: true, locked: false };
  const saveVisuals = (visuals, revision) => post('/api/editor-projects/' + project.id,
    { schemaVersion: 3, revision, titles: ['Opening', 'Explanation'], visuals, references: ['binary-tree'] });
  const response = await saveVisuals([visual, { ...visual, id: 'visual-two', x: 120 }], saved.revision);
  assert.equal(response.status, 200);
  const placed = await response.json();
  assert.equal(placed.visuals.length, 2);
  assert.equal(placed.visuals[1].trackId, placed.tracks[0].id);
  assert.equal(placed.scenes[0].state, 'draft');
  assert.equal((await saveVisuals([{ ...visual, durationFrames: 0 }], placed.revision)).status, 400);
  assert.equal((await saveVisuals([{ ...visual, trackId: 'missing' }], placed.revision)).status, 400);
  assert.equal((await saveVisuals([visual, visual], placed.revision)).status, 400);
  assert.equal((await saveVisuals([{ ...visual, startFrame: 45, durationFrames: 2 }], placed.revision)).status, 400);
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

test('visual track reordering changes compositing order without changing clip data', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Layers.', goal: 'Layers', seconds: 4, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Layers.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = (name) => page.getByRole('button', { name, exact: true });
  for (const [name, color, fill] of [['Binary Tree', 'red', '#dd3322'], ['Counter', 'blue', '#2244dd']]) {
    await button('Add ' + name).click(); await button('Source Code').click();
    await page.getByLabel('HTML / SVG / JavaScript', { exact: true }).fill('<div data-color="' + color + '" style="width:100%;height:100%;background:' + fill + '"></div>');
    await page.frameLocator('iframe[title="' + name + ' layer"]').locator('[data-color="' + color + '"]').waitFor();
  }
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const original = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  await page.frameLocator('iframe[title="Counter layer"]').locator('body').evaluate(() => { window.reorderToken = 'keep-runtime'; });
  await page.frameLocator('iframe[title="Binary Tree layer"]').locator('body').evaluate(() => { window.reorderToken = 'keep-runtime'; });
  async function centerColor() {
    await page.frameLocator('iframe[title="Counter layer"]').locator('body').evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const shot = await page.locator('.scene-editor-canvas').screenshot();
    return page.evaluate(async (data) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
      const context = canvas.getContext('2d'); context.drawImage(img, 0, 0);
      return [...context.getImageData(Math.floor(img.width / 2), Math.floor(img.height / 2), 1, 1).data].slice(0, 3);
    }, shot.toString('base64'));
  }
  assert.deepEqual(await centerColor(), [34, 68, 221]);
  assert.equal(await button('Visual 02 Track options').isEnabled(), true);
  await button('Visual 02 Track options').click();
  assert.equal(await button('Move track up').isDisabled(), true);
  assert.equal(await button('Move track down').isEnabled(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog', { name: 'Track options for Visual 02', exact: true }).count(), 0);
  await button('Visual 02 Track options').click();
  await page.getByRole('heading', { name: 'Video project', exact: true }).click();
  assert.equal(await page.getByRole('dialog', { name: 'Track options for Visual 02', exact: true }).count(), 0);
  await button('Visual 01 Track options').click();
  assert.equal(await button('Move track down').isDisabled(), true);
  await button('Move track up').click();
  assert.equal(await page.getByRole('textbox', { name: /^Track name / }).first().inputValue(), 'Visual 01');
  assert.deepEqual(await centerColor(), [221, 51, 34]);
  assert.equal(await page.frameLocator('iframe[title="Counter layer"]').locator('body').evaluate(() => window.reorderToken), 'keep-runtime');
  assert.equal(await page.frameLocator('iframe[title="Binary Tree layer"]').locator('body').evaluate(() => window.reorderToken), 'keep-runtime');
  await button('Project Visuals').click();
  assert.equal(await page.getByRole('button', { name: /^Select layer / }).first().getAttribute('aria-label'), 'Select layer Binary Tree');
  await button('Gallery').click();
  await button('Undo').click(); assert.deepEqual(await centerColor(), [34, 68, 221]);
  await button('Redo').click(); assert.deepEqual(await centerColor(), [221, 51, 34]);
  await button('Visual 01 Lock').click();
  await button('Visual 01 Track options').click(); await button('Move track down').click();
  assert.deepEqual(await centerColor(), [34, 68, 221]);
  assert.equal(await button('Visual 01 Lock').getAttribute('aria-pressed'), 'true');
  await button('Visual 01 Track options').click(); await button('Move track up').click();
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload(); await page.frameLocator('iframe[title="Counter layer"]').locator('[data-color="blue"]').waitFor();
  assert.deepEqual(await centerColor(), [221, 51, 34]);
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.deepEqual(saved.tracks.map(({ id }) => id), original.tracks.map(({ id }) => id).toReversed());
  assert.equal(saved.tracks[1].locked, true);
  assert.deepEqual(saved.visuals, original.visuals);
  assert.deepEqual(saved.scenes, original.scenes);
});

test('Gallery previews play and seek independently and add template defaults to the project', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Count.', goal: 'Count', seconds: 10, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Count.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  draft = await post('/' + draft.id + '/approve', { revision: draft.revision, script: draft.script });
  await post('/' + draft.id + '/scenes', { revision: draft.revision });
  await post('/' + draft.id + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Add Counter').waitFor();
  assert.equal(await button('Preview Counter').count(), 1);
  await button('Preview Counter').click();
  const dialog = page.getByRole('dialog', { name: 'Counter preview', exact: true });
  const control = name => dialog.getByRole('button', { name, exact: true });
  const frame = dialog.getByLabel('Template frame', { exact: true });
  const output = page.frameLocator('iframe[title="Counter template preview"]').locator('output');
  assert.equal(await frame.inputValue(), '0');
  await frame.fill('17'); await output.filter({ hasText: /^17$/ }).waitFor();
  await control('Next frame').click(); await output.filter({ hasText: /^18$/ }).waitFor();
  await control('Previous frame').click(); await output.filter({ hasText: /^17$/ }).waitFor();
  await control('Play').click();
  await page.waitForFunction(() => Number(document.querySelector('[aria-label="Template frame"]').value) > 17);
  await control('Pause').click();
  const paused = await frame.inputValue();
  await dialog.evaluate(() => new Promise(resolve => {
    let ticks = 0;
    const next = () => { if (++ticks === 8) resolve(); else requestAnimationFrame(next); };
    requestAnimationFrame(next);
  }));
  assert.equal(await frame.inputValue(), paused);
  await frame.fill('119'); await output.filter({ hasText: /^119$/ }).waitFor();
  assert.equal(await control('Next frame').isDisabled(), true);
  await frame.fill('118'); await control('Loop playback').click(); await control('Play').click();
  await page.waitForFunction(() => Number(document.querySelector('[aria-label="Template frame"]').value) < 118);
  await control('Close preview').click();
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.getByRole('slider', { name: 'Project playhead', exact: true }).getAttribute('aria-valuenow'), '0');
  assert.equal(await button('Undo').isDisabled(), true);
  assert.equal(await page.getByRole('status').filter({ hasText: /^Saved$/ }).count(), 1);
  await page.getByRole('slider', { name: 'Project playhead', exact: true }).focus();
  for (let step = 0; step < 12; step++) await page.keyboard.press('ArrowRight');
  await button('Preview Counter').click(); assert.equal(await frame.inputValue(), '0');
  await frame.fill('25'); await control('Add to canvas').click();
  assert.equal(await dialog.count(), 0);
  await page.frameLocator('iframe[title="Counter layer"]').locator('output').filter({ hasText: /^0$/ }).waitFor();
  await button('Timing').click();
  assert.equal(await page.getByLabel('Start frame', { exact: true }).inputValue(), '12');
  assert.equal(await page.getByLabel('Source in frame', { exact: true }).inputValue(), '0');
  await button('Undo').click(); assert.equal(await button('Timeline visual Counter').count(), 0);
  await button('Preview Binary Tree').click();
  await page.frameLocator('iframe[title="Binary Tree template preview"]').locator('svg').waitFor();
  await page.keyboard.press('Control+y');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Preview Binary Tree');
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(await button('Redo').isEnabled(), true);
  assert.equal(await button('Timeline visual Counter').count(), 0);
});

test('empty visual tracks delete with guarded actions, Undo, unique names and saved records', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Count.', goal: 'Count', seconds: 10, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Count.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  draft = await post('/' + draft.id + '/approve', { revision: draft.revision, script: draft.script });
  await post('/' + draft.id + '/scenes', { revision: draft.revision });
  await post('/' + draft.id + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Add Counter').click(); await button('+ Track').click(); await button('+ Track').click();
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const original = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  await page.frameLocator('iframe[title="Counter layer"]').locator('body').evaluate(() => { window.deleteTrackRuntime = 'keep'; });
  await button('Visual 01 Track options').click();
  assert.equal(await button('Delete empty track').count(), 1);
  assert.equal(await button('Delete empty track').isDisabled(), true); await page.keyboard.press('Escape');
  await button('Visual 02 Lock').click(); await button('Visual 02 Track options').click();
  assert.equal(await button('Delete empty track').isDisabled(), true); await page.keyboard.press('Escape');
  await button('Visual 02 Lock').click(); await button('Visual 02 Collapse track').click();
  await button('Visual 02 Track options').click(); await button('Delete empty track').click();
  assert.equal(await page.getByRole('textbox', { name: 'Track name Visual 02', exact: true }).count(), 0);
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Visual 03 Track options');
  assert.equal(await page.frameLocator('iframe[title="Counter layer"]').locator('body').evaluate(() => window.deleteTrackRuntime), 'keep');
  await button('Undo').click(); assert.equal(await button('Visual 02 Expand track').count(), 1);
  await button('Redo').click(); assert.equal(await button('Visual 02 Track options').count(), 0);
  await button('+ Track').click(); assert.equal(await page.getByRole('textbox', { name: 'Track name Visual 04', exact: true }).count(), 1);
  await button('Undo').click();
  await button('Timeline visual Counter').click(); await button('Duplicate').click();
  assert.equal(await page.getByRole('textbox', { name: 'Track name Visual 04', exact: true }).count(), 1);
  await button('Undo').click();
  await button('Visual 03 Track options').click(); await button('Delete empty track').click();
  assert.equal(await page.getByRole('textbox', { name: /^Track name / }).count(), 1);
  await button('Timeline visual Counter').click(); await button('Delete').click();
  await button('Visual 01 Track options').click(); assert.equal(await button('Delete empty track').isDisabled(), true);
  await page.keyboard.press('Escape'); await button('Undo').click();
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.deepEqual(saved.tracks, [original.tracks[0]]); assert.deepEqual(saved.visuals, original.visuals);
  assert.deepEqual(saved.scenes, original.scenes);
  await page.reload(); await button('Timeline visual Counter').waitFor();
  assert.equal(await page.getByRole('textbox', { name: /^Track name / }).count(), 1);
});

test('visual tracks collapse independently without changing the composition or document history', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Count.', goal: 'Count', seconds: 10, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Count.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  draft = await post('/' + draft.id + '/approve', { revision: draft.revision, script: draft.script });
  await post('/' + draft.id + '/scenes', { revision: draft.revision });
  await post('/' + draft.id + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Add Counter').click(); await button('+ Track').click();
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const original = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  await page.reload(); await button('Timeline visual Counter').waitFor();
  const lane = name => page.getByLabel('Visual track ' + name, { exact: true });
  const firstBounds = await lane('Visual 01').boundingBox();
  const secondBounds = await lane('Visual 02').boundingBox();
  assert.equal(firstBounds.height, 44); assert.equal(secondBounds.height, 44);
  await page.frameLocator('iframe[title="Counter layer"]').locator('body').evaluate(() => { window.collapseRuntime = 'keep'; });
  assert.equal(await button('Visual 01 Collapse track').count(), 1);
  await button('Visual 01 Collapse track').click();
  assert.equal(await button('Visual 01 Expand track').getAttribute('aria-expanded'), 'false');
  assert.equal((await lane('Visual 01').boundingBox()).height, 28);
  assert.equal((await lane('Visual 02').boundingBox()).height, 44);
  const header = page.getByRole('textbox', { name: 'Track name Visual 01', exact: true }).locator('..').locator('..');
  assert.equal((await header.boundingBox()).height, 28);
  assert.equal(await button('Undo').isDisabled(), true);
  assert.equal(await page.getByRole('status').filter({ hasText: /^Saved$/ }).count(), 1);
  assert.equal(await page.frameLocator('iframe[title="Counter layer"]').locator('body').evaluate(() => window.collapseRuntime), 'keep');
  await button('Timeline visual Counter').click(); await button('Timing').click();
  await page.getByRole('slider', { name: 'End of Counter', exact: true }).focus(); await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '119');
  await button('Undo').click();
  assert.equal((await lane('Visual 01').boundingBox()).height, 28);
  assert.equal(await button('Undo').isDisabled(), true);
  await button('Visual 01 Lock').click();
  await button('Visual 01 Expand track').click(); await button('Visual 01 Collapse track').click();
  assert.equal((await lane('Visual 01').boundingBox()).height, 28);
  await button('Visual 01 Track options').click(); await button('Move track up').click();
  assert.equal((await lane('Visual 01').boundingBox()).height, 28);
  assert.equal((await lane('Visual 02').boundingBox()).height, 44);
  await button('Undo').click(); await button('Undo').click();
  assert.equal(await button('Undo').isDisabled(), true);
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.deepEqual(saved.visuals, original.visuals); assert.deepEqual(saved.tracks, original.tracks);
  await button('Visual 02 Collapse track').click();
  assert.equal((await lane('Visual 02').boundingBox()).height, 28);
  const target = await lane('Visual 02').boundingBox();
  const card = page.locator('.visual-gallery article').filter({ has: button('Add Binary Tree') });
  await card.dragTo(lane('Visual 02'), { targetPosition: { x: target.width / 4, y: 14 } });
  assert.equal(await lane('Visual 02').getByRole('button', { name: 'Timeline visual Binary Tree', exact: true }).count(), 1);
  assert.equal((await lane('Visual 02').boundingBox()).height, 28);
  await button('Undo').click(); assert.equal(await button('Timeline visual Binary Tree').count(), 0);
  const clipBounds = await button('Timeline visual Counter').boundingBox();
  const scale = (await lane('Visual 01').boundingBox()).width / 150;
  await page.mouse.move(clipBounds.x + clipBounds.width / 2, clipBounds.y + clipBounds.height / 2);
  await page.mouse.down(); await page.mouse.move(clipBounds.x + clipBounds.width / 2 + 10 * scale, clipBounds.y + clipBounds.height / 2, { steps: 4 }); await page.mouse.up();
  await button('Timing').click();
  assert.equal(await page.getByLabel('Start frame', { exact: true }).inputValue(), '10');
  await button('Undo').click();
  assert.equal((await lane('Visual 01').boundingBox()).height, 28);
  await button('Visual 01 Expand track').click();
  assert.equal((await lane('Visual 01').boundingBox()).height, 44);
  await page.reload(); await button('Timeline visual Counter').waitFor();
  assert.equal((await lane('Visual 01').boundingBox()).height, 44);
  assert.equal((await lane('Visual 02').boundingBox()).height, 44);
});

test('canvas Snap aligns dragged visuals and Guides respect zoom, Alt and cancellation', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Tree.', goal: 'Tree', seconds: 10, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Tree.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  draft = await post('/' + draft.id + '/approve', { revision: draft.revision, script: draft.script });
  await post('/' + draft.id + '/scenes', { revision: draft.revision });
  await post('/' + draft.id + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Add Binary Tree').click();
  const x = page.getByLabel('Position X', { exact: true });
  await x.fill('30'); await page.getByLabel('Position Y', { exact: true }).fill('200');
  await page.getByLabel('Position Y', { exact: true }).blur();
  const toolbar = page.locator('.canvas-toolbar');
  const snap = toolbar.getByRole('button', { name: 'Snap', exact: true });
  const guides = toolbar.getByRole('button', { name: 'Guides', exact: true });
  assert.equal(await snap.isEnabled(), true);
  assert.equal(await snap.getAttribute('aria-pressed'), 'false');
  const drag = async (targetX, { alt = false, cancel = false, guide = false } = {}) => {
    const currentX = Number(await x.inputValue());
    const bounds = await button('Select visual Binary Tree').boundingBox();
    const scale = (await page.locator('.scene-editor-canvas').boundingBox()).width / 360;
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width / 2 + (targetX - currentX) * scale, bounds.y + bounds.height / 2, { steps: 4 });
    assert.equal(await page.getByLabel('Canvas snap guide x', { exact: true }).count(), guide ? 1 : 0);
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
    if (alt) await page.keyboard.up('Alt');
    assert.equal(await page.getByLabel('Canvas snap guide x', { exact: true }).count(), 0);
  };
  await drag(5); assert.equal(await x.inputValue(), '5'); await button('Undo').click();
  await snap.click(); await drag(5, { guide: true }); assert.equal(await x.inputValue(), '0'); await button('Undo').click();
  await guides.click(); await drag(5); assert.equal(await x.inputValue(), '0'); await button('Undo').click();
  await guides.click(); await drag(5, { alt: true }); assert.equal(await x.inputValue(), '5'); await button('Undo').click();
  await drag(5, { guide: true, cancel: true }); assert.equal(await x.inputValue(), '30'); assert.equal(await button('Redo').isEnabled(), true);
  await page.getByLabel('Canvas zoom', { exact: true }).selectOption('200');
  await drag(12); assert.equal(await x.inputValue(), '12'); await button('Undo').click();
  await page.getByLabel('Canvas zoom', { exact: true }).selectOption('100');
  await page.getByLabel('Rotation', { exact: true }).fill('90');
  await page.getByLabel('Scale', { exact: true }).fill('2'); await page.getByLabel('Scale', { exact: true }).blur();
  await drag(44, { guide: true }); assert.equal(await x.inputValue(), '40'); await button('Undo').click();
  await page.getByLabel('Rotation', { exact: true }).fill('0');
  await page.getByLabel('Scale', { exact: true }).fill('1'); await page.getByLabel('Scale', { exact: true }).blur();
  await button('Add Server').click();
  await page.getByLabel('Width', { exact: true }).fill('20'); await page.getByLabel('Height', { exact: true }).fill('20');
  await x.fill('100'); await page.getByLabel('Position Y', { exact: true }).fill('200'); await page.getByLabel('Position Y', { exact: true }).blur();
  await button('Timeline visual Binary Tree').click();
  await drag(103, { guide: true }); assert.equal(await x.inputValue(), '100'); await button('Undo').click();
  await button('Visual 02 Visibility').click();
  await drag(103); assert.equal(await x.inputValue(), '103'); await button('Undo').click();
  await button('Visual 02 Visibility').click();
  await button('Timeline visual Server').click(); await button('Timing').click();
  await page.getByLabel('Duration frames', { exact: true }).fill('20'); await page.getByLabel('Start frame', { exact: true }).fill('100');
  await page.getByLabel('Start frame', { exact: true }).blur(); await button('Timeline visual Binary Tree').click();
  await drag(103); assert.equal(await x.inputValue(), '103'); await button('Undo').click();
  await drag(5, { guide: true });
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload(); await button('Timeline visual Binary Tree').click();
  assert.equal(await x.inputValue(), '0'); assert.equal(await snap.getAttribute('aria-pressed'), 'false');
});

test('Trim edges preserve source animation while Stretch retains its existing behavior', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Count.', goal: 'Count', seconds: 10, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Count.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  draft = await post('/' + draft.id + '/approve', { revision: draft.revision, script: draft.script });
  await post('/' + draft.id + '/scenes', { revision: draft.revision });
  await post('/' + draft.id + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Add Counter').click(); await button('Timing').click();
  const start = page.getByLabel('Start frame', { exact: true });
  const duration = page.getByLabel('Duration frames', { exact: true });
  const source = page.getByLabel('Source in frame', { exact: true });
  await duration.fill('60'); await start.fill('30'); await source.fill('20'); await source.blur();
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const playhead = page.getByRole('slider', { name: 'Project playhead', exact: true });
  const seek = async frame => { await playhead.focus(); await page.keyboard.press('Home'); for (let step = 0; step < frame; step++) await page.keyboard.press('ArrowRight'); };
  await seek(40);
  const output = page.frameLocator('iframe[title="Counter layer"]').locator('output');
  await output.filter({ hasText: /^30$/ }).waitFor();
  const edge = page.getByRole('slider', { name: 'Start of Counter', exact: true });
  const mode = page.getByLabel('Clip edge mode', { exact: true });
  assert.equal(await mode.count(), 1);
  assert.equal(await mode.inputValue(), 'stretch');
  await edge.focus(); await page.keyboard.press('Shift+ArrowRight');
  assert.equal(await source.inputValue(), '20');
  await output.filter({ hasText: /^20$/ }).waitFor();
  await button('Undo').click(); await output.filter({ hasText: /^30$/ }).waitFor();
  await mode.selectOption('trim');
  await edge.focus(); await page.keyboard.press('Shift+ArrowRight');
  assert.equal(await start.inputValue(), '40'); assert.equal(await duration.inputValue(), '50'); assert.equal(await source.inputValue(), '30');
  await output.filter({ hasText: /^30$/ }).waitFor();
  await button('Undo').click(); assert.equal(await start.inputValue(), '30'); assert.equal(await source.inputValue(), '20');
  await button('Redo').click(); assert.equal(await source.inputValue(), '30');
  await edge.focus(); for (let step = 0; step < 5; step++) await page.keyboard.press('Shift+ArrowLeft');
  assert.equal(await start.inputValue(), '10'); assert.equal(await duration.inputValue(), '80'); assert.equal(await source.inputValue(), '0');
  await output.filter({ hasText: /^30$/ }).waitFor();
  const lane = page.getByLabel('Visual track Visual 01', { exact: true });
  const laneBounds = await lane.boundingBox();
  const perFrame = laneBounds.width / 150;
  const originalEdge = await edge.boundingBox();
  await page.mouse.move(originalEdge.x + originalEdge.width / 2, originalEdge.y + originalEdge.height / 2);
  await page.mouse.down(); await page.mouse.move(originalEdge.x + originalEdge.width / 2 + 12 * perFrame, originalEdge.y + originalEdge.height / 2, { steps: 4 }); await page.mouse.up();
  await button('Timing').click();
  assert.equal(await start.inputValue(), '22'); assert.equal(await source.inputValue(), '12');
  await output.filter({ hasText: /^30$/ }).waitFor();
  await button('Undo').click(); assert.equal(await start.inputValue(), '10'); assert.equal(await source.inputValue(), '0');
  const dragStart = async (delta, cancel = false, alt = false) => {
    const bounds = await edge.boundingBox();
    const scale = (await lane.boundingBox()).width / 150;
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + delta * scale, bounds.y + bounds.height / 2, { steps: 4 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up(); await button('Timing').click();
    if (alt) await page.keyboard.up('Alt');
  };
  await page.locator('.scene-timeline-toolbar').getByRole('button', { name: 'Snap', exact: true }).click();
  await dragStart(29.5);
  assert.equal(await start.inputValue(), '40'); assert.equal(await source.inputValue(), '30');
  await output.filter({ hasText: /^30$/ }).waitFor();
  await button('Undo').click();
  await dragStart(29.2, false, true);
  assert.equal(await start.inputValue(), '39'); assert.equal(await source.inputValue(), '29');
  await output.filter({ hasText: /^30$/ }).waitFor();
  await button('Undo').click();
  assert.equal(await button('Redo').isEnabled(), true);
  await dragStart(12, true);
  assert.equal(await start.inputValue(), '10'); assert.equal(await source.inputValue(), '0');
  assert.equal(await button('Redo').isEnabled(), true);
  await button('Timeline visual Counter').focus(); await page.keyboard.press('Shift+ArrowRight');
  assert.equal(await start.inputValue(), '20'); assert.equal(await source.inputValue(), '0');
  await button('Undo').click();
  await page.getByRole('slider', { name: 'End of Counter', exact: true }).focus(); await page.keyboard.press('Shift+ArrowLeft');
  assert.equal(await duration.inputValue(), '70'); assert.equal(await source.inputValue(), '0');
  await button('Undo').click();
  await button('Visual 01 Lock').click();
  await edge.focus(); await page.keyboard.press('ArrowRight');
  assert.equal(await start.inputValue(), '10'); assert.equal(await source.inputValue(), '0');
  await button('Visual 01 Lock').click();
  await source.fill(String(Number.MAX_SAFE_INTEGER - 2)); await source.blur();
  await edge.focus(); await page.keyboard.press('Shift+ArrowRight');
  assert.equal(await start.inputValue(), '12'); assert.equal(await source.inputValue(), String(Number.MAX_SAFE_INTEGER));
  await button('Undo').click(); await source.fill('0'); await source.blur();
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.waitForFunction(() => Math.abs(document.querySelector('.scene-timeline-content').getBoundingClientRect().width - document.querySelector('.scene-timeline-scroll').clientWidth) < 1);
  await seek(9);
  await dragStart(-2);
  assert.equal(await start.inputValue(), '10'); assert.equal(await source.inputValue(), '0');
  assert.equal(await page.getByLabel('Snap target', { exact: true }).count(), 0);
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload(); await button('Timeline visual Counter').click(); await button('Timing').click();
  assert.equal(await start.inputValue(), '10'); assert.equal(await source.inputValue(), '0'); assert.equal(await duration.inputValue(), '80');
  assert.equal(await mode.inputValue(), 'stretch');
});

test('Gallery drops place independent visuals on timeline tracks at global frames', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'First.', goal: 'First', seconds: 10, background: '', manim: '', web: '' },
    { ending: 'Second.', goal: 'Second', seconds: 10, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'First. Second.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  draft = await post('/' + draft.id + '/approve', { revision: draft.revision, script: draft.script });
  await post('/' + draft.id + '/scenes', { revision: draft.revision });
  await post('/' + draft.id + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = name => page.getByRole('button', { name, exact: true });
  const lane = page.getByLabel('Visual track Visual 01', { exact: true });
  await lane.waitFor();
  await page.waitForFunction(() => Math.abs(document.querySelector('.scene-timeline-content').getBoundingClientRect().width - document.querySelector('.scene-timeline-scroll').clientWidth) < 1);
  const card = page.locator('.visual-gallery article').filter({ has: button('Add Binary Tree') });
  const total = Number(await page.getByRole('slider', { name: 'Project playhead', exact: true }).getAttribute('aria-valuemax')) + 1;
  const laneBounds = await lane.boundingBox();
  await card.dragTo(lane, { targetPosition: { x: laneBounds.width / 4, y: 22 } });
  await button('Timeline visual Binary Tree').waitFor({ timeout: 3000 });
  await button('Timing').click();
  assert.equal(Number(await page.getByLabel('Start frame', { exact: true }).inputValue()), Math.round(total / 4));
  assert.equal(await page.getByRole('slider', { name: 'Project playhead', exact: true }).getAttribute('aria-valuenow'), String(Math.round(total / 4)));
  assert.equal(await page.getByRole('textbox', { name: /^Track name / }).count(), 1);
  await button('Undo').click(); assert.equal(await button('Timeline visual Binary Tree').count(), 0);
  await button('Redo').click(); assert.equal(await button('Timeline visual Binary Tree').count(), 1);
  const source = await card.boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + 5); await page.mouse.down();
  await page.mouse.move(source.x + source.width / 2 + 12, source.y + 5);
  await page.mouse.move(laneBounds.x + laneBounds.width / 2, laneBounds.y + 22);
  await page.mouse.move(laneBounds.x + laneBounds.width / 2, laneBounds.y + 22);
  await page.getByLabel('Gallery placement', { exact: true }).waitFor({ timeout: 3000 });
  assert.match(await page.getByLabel('Gallery placement', { exact: true }).textContent(), /Add visual/);
  await page.keyboard.press('Escape'); await page.mouse.up();
  assert.equal(await page.getByLabel('Gallery placement', { exact: true }).count(), 0);
  const unknown = await page.evaluateHandle(() => {
    const transfer = new DataTransfer(); transfer.setData('application/x-studio-template', 'unknown-template'); return transfer;
  });
  await lane.dispatchEvent('drop', { dataTransfer: unknown, clientX: laneBounds.x + 20 });
  await unknown.dispose();
  await button('Undo').click(); assert.equal(await button('Timeline visual Binary Tree').count(), 0);
  await button('Redo').click();
  await button('Visual 01 Lock').click();
  await card.dragTo(lane, { targetPosition: { x: laneBounds.width / 2, y: 22 } });
  assert.equal(await button('Timeline visual Binary Tree').count(), 1);
  await card.dragTo(page.getByLabel('Music track', { exact: true }));
  await card.dragTo(page.locator('.scene-timeline-lane').first());
  assert.equal(await button('Timeline visual Binary Tree').count(), 1);
  await button('Visual 01 Lock').click();
  await page.getByLabel('Timeline zoom', { exact: true }).fill('2');
  const scroll = page.locator('.scene-timeline-scroll');
  await scroll.evaluate(element => { element.scrollLeft = 300; });
  const zoomed = await lane.boundingBox();
  const scrollBounds = await scroll.boundingBox();
  const targetX = scrollBounds.x + scrollBounds.width - 100;
  const expected = Math.round((targetX - zoomed.x) * total / zoomed.width);
  await card.dragTo(lane, { targetPosition: { x: targetX - zoomed.x, y: 22 } });
  assert.equal(await button('Timeline visual Binary Tree').count(), 2);
  await button('Timing').click();
  assert.equal(Number(await page.getByLabel('Start frame', { exact: true }).inputValue()), expected);
  await scroll.evaluate(element => { element.scrollLeft = element.scrollWidth - element.clientWidth; });
  const endBounds = await lane.boundingBox();
  await card.dragTo(lane, { targetPosition: { x: endBounds.width - 1, y: 22 } });
  await button('Timing').click();
  assert.equal(Number(await page.getByLabel('Start frame', { exact: true }).inputValue()), total - 1);
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.equal(saved.visuals.length, 3); assert.equal(saved.tracks.length, 1);
  assert.notEqual(saved.visuals[0].id, saved.visuals[1].id);
  assert.equal(saved.visuals[1].startFrame, expected);
  assert.equal(saved.visuals[1].durationFrames, Math.min(120, total - expected));
  assert.equal(saved.visuals[0].trackId, saved.visuals[1].trackId);
  assert.equal(saved.visuals[1].sourceInFrame, 0);
  assert.equal(saved.visuals[2].startFrame, total - 1); assert.equal(saved.visuals[2].durationFrames, 1);
  assert.equal(new Set(saved.visuals.map(visual => visual.id)).size, 3);
  assert.equal(saved.visuals[0].startFrame + saved.visuals[0].durationFrames > total / 2, true);
  await page.reload(); await button('Timeline visual Binary Tree').first().waitFor();
  assert.equal(await button('Timeline visual Binary Tree').count(), 3);
});

test('Hand pans the canvas without editing clips, cancels safely and Fit resets the view', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Tree.', goal: 'Tree', seconds: 4, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Tree.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  draft = await post('/' + draft.id + '/approve', { revision: draft.revision, script: draft.script });
  await post('/' + draft.id + '/scenes', { revision: draft.revision });
  await post('/' + draft.id + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Add Binary Tree').click();
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const original = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  await page.reload(); await button('Hand').waitFor();
  await button('Project Visuals').click(); await button('Select layer Binary Tree').click();
  const centered = await page.locator('.scene-editor-canvas').boundingBox();
  assert.equal(await button('Hand').isEnabled(), true);
  await button('Hand').click();
  assert.equal(await button('Hand').getAttribute('aria-pressed'), 'true');
  await page.getByLabel('Canvas zoom', { exact: true }).selectOption('150');
  const canvas = page.locator('.scene-editor-canvas');
  const start = await canvas.boundingBox();
  const layer = await button('Select visual Binary Tree').boundingBox();
  await page.mouse.move(layer.x + layer.width / 2, layer.y + layer.height / 2);
  await page.mouse.down(); await page.mouse.move(layer.x + layer.width / 2 + 48, layer.y + layer.height / 2 + 32, { steps: 4 }); await page.mouse.up();
  const moved = await canvas.boundingBox();
  assert.ok(Math.abs(moved.x - start.x - 48) < 1);
  assert.ok(Math.abs(moved.y - start.y - 32) < 1);
  assert.equal(await button('Undo').isDisabled(), true);
  assert.equal(await page.getByRole('status').filter({ hasText: /^Saved$/ }).count(), 1);
  const point = { x: moved.x + moved.width / 2, y: moved.y + moved.height / 2 };
  await page.mouse.move(point.x, point.y); await page.mouse.down(); await page.mouse.move(point.x - 20, point.y - 15);
  await page.keyboard.press('Escape'); await page.mouse.up();
  const cancelled = await canvas.boundingBox();
  assert.ok(Math.abs(cancelled.x - moved.x) < 1 && Math.abs(cancelled.y - moved.y) < 1);
  const viewport = page.locator('.canvas-viewport');
  const background = await viewport.boundingBox();
  for (const interruption of ['pointercancel', 'lostcapture']) {
    await viewport.evaluate(element => element.ownerDocument.addEventListener('pointerdown', event => {
      element.dataset.testPointerId = String(event.pointerId);
    }, { once: true, capture: true }));
    await page.mouse.move(background.x + 5, background.y + 5); await page.mouse.down();
    await page.mouse.move(background.x + 25, background.y + 15);
    assert.ok(Math.abs((await canvas.boundingBox()).x - moved.x - 20) < 1);
    await viewport.evaluate((element, interruption) => {
      const pointerId = Number(element.dataset.testPointerId);
      if (interruption === 'pointercancel') element.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId }));
      else element.releasePointerCapture(pointerId);
      delete element.dataset.testPointerId;
    }, interruption);
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector('.canvas-viewport').dataset.panning === 'false');
    const restored = await canvas.boundingBox();
    assert.ok(Math.abs(restored.x - moved.x) < 1 && Math.abs(restored.y - moved.y) < 1, interruption);
  }
  await button('Select').click();
  assert.equal(await button('Select').getAttribute('aria-pressed'), 'true');
  const beforeX = Number(await page.getByLabel('Position X', { exact: true }).inputValue());
  const visual = await button('Select visual Binary Tree').boundingBox();
  await page.mouse.move(visual.x + visual.width / 2, visual.y + visual.height / 2);
  await page.mouse.down(); await page.mouse.move(visual.x + visual.width / 2 + moved.width / 10, visual.y + visual.height / 2); await page.mouse.up();
  assert.equal(Number(await page.getByLabel('Position X', { exact: true }).inputValue()), beforeX + 36);
  await button('Undo').click();
  await button('Fit').click();
  assert.equal(await page.getByLabel('Canvas zoom', { exact: true }).inputValue(), '100');
  const fitted = await canvas.boundingBox();
  assert.deepEqual(fitted, centered);
  await button('Fit').click();
  assert.deepEqual(await canvas.boundingBox(), fitted);
  assert.equal(await button('Undo').isDisabled(), true);
  assert.equal(await button('Redo').isEnabled(), true);
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.deepEqual(saved.visuals, original.visuals);
});

test('canvas resize and rotation handles preserve anchors, support zoom and undo, and save transforms', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Tree.', goal: 'Tree', seconds: 4, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Tree.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const handle = (name) => page.getByRole(name === 'Rotate' ? 'slider' : 'button', { name: name + ' Binary Tree', exact: true });
  const value = async (name) => Number(await page.getByLabel(name, { exact: true }).inputValue());
  assert.equal(await button('Align').isDisabled(), true);
  await button('Add Binary Tree').click();
  await handle('Resize south-east').waitFor({ timeout: 5000 });
  async function resize(name, dx, dy, shift = false, cancel = false) {
    const target = handle('Resize ' + name); await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox(), canvas = await page.locator('.scene-editor-canvas').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + dx * canvas.width / 360, y + dy * canvas.height / 640, { steps: 8 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up(); if (shift) await page.keyboard.up('Shift');
  }
  await resize('south-east', 36, 24);
  assert.equal(await value('Width'), 276); assert.equal(await value('Height'), 184);
  assert.equal(await value('Position X'), 60); assert.equal(await value('Position Y'), 240);
  await button('Undo').click(); assert.equal(await value('Width'), 240);
  await resize('south-east', 24, 0, true);
  assert.equal(await value('Width'), 264); assert.equal(await value('Height'), 176);
  await button('Undo').click();
  await page.getByLabel('Rotation', { exact: true }).fill('90');
  await page.getByLabel('Scale', { exact: true }).fill('1.5');
  await button('Fit').click();
  const anchorBefore = await handle('Resize west').boundingBox();
  await resize('east', 0, 36);
  assert.equal(await value('Width'), 264); assert.equal(await value('Height'), 160);
  assert.equal(await value('Position X'), 48); assert.equal(await value('Position Y'), 258);
  const anchorAfter = await handle('Resize west').boundingBox();
  assert.ok(Math.abs(anchorBefore.x - anchorAfter.x) < 1 && Math.abs(anchorBefore.y - anchorAfter.y) < 1);
  await button('Undo').click();
  await page.getByLabel('Rotation', { exact: true }).fill('0');
  await page.getByLabel('Scale', { exact: true }).fill('1');
  await page.getByLabel('Canvas zoom', { exact: true }).selectOption('150');
  await resize('south-east', 36, 24, false, true);
  assert.equal(await value('Width'), 240);
  await resize('south-east', 36, 24);
  assert.equal(await value('Width'), 276); assert.equal(await value('Height'), 184);
  await button('Undo').click();
  await page.getByLabel('Canvas zoom', { exact: true }).selectOption('100');
  const rotate = handle('Rotate'); await rotate.scrollIntoViewIfNeeded();
  const rotationBox = await rotate.boundingBox(), visualBox = await button('Select visual Binary Tree').boundingBox();
  const centerX = visualBox.x + visualBox.width / 2, centerY = visualBox.y + visualBox.height / 2;
  const radius = Math.hypot(rotationBox.x + rotationBox.width / 2 - centerX, rotationBox.y + rotationBox.height / 2 - centerY);
  await page.mouse.move(rotationBox.x + rotationBox.width / 2, rotationBox.y + rotationBox.height / 2); await page.mouse.down();
  await page.mouse.move(centerX + radius, centerY, { steps: 8 }); await page.mouse.up();
  assert.ok(Math.abs(await value('Rotation') - 90) < 1);
  await button('Undo').click(); assert.equal(await value('Rotation'), 0);
  await handle('Rotate').focus(); await page.keyboard.press('Shift+ArrowRight');
  assert.equal(await value('Rotation'), 15);
  await handle('Resize east').focus(); await page.keyboard.press('ArrowRight');
  assert.equal(await value('Width'), 241);
  await page.keyboard.press('Control+z'); assert.equal(await value('Width'), 240);
  await button('Lock').click(); assert.equal(await handle('Resize south-east').count(), 0);
  assert.equal(await button('Align').isDisabled(), true);
  await button('Unlock').click();
  await button('Visual 01 Lock').click(); assert.equal(await handle('Rotate').count(), 0);
  assert.equal(await button('Align').isDisabled(), true);
  await button('Visual 01 Lock').click();
  assert.equal(await button('Align').isEnabled(), true);
  await button('Align').click(); await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog', { name: 'Align visual to canvas', exact: true }).count(), 0);
  assert.equal(await button('Align').evaluate((element) => element === document.activeElement), true);
  await button('Align').click(); await page.getByRole('heading', { name: 'Video project', exact: true }).click();
  assert.equal(await page.getByRole('dialog', { name: 'Align visual to canvas', exact: true }).count(), 0);
  await page.getByLabel('Rotation', { exact: true }).fill('90');
  await page.getByLabel('Scale', { exact: true }).fill('2');
  async function align(name) { await button('Align').click(); await button('Align ' + name).click(); }
  await align('left'); assert.equal(await value('Position X'), 40);
  await align('top'); assert.equal(await value('Position Y'), 160);
  await button('Undo').click(); assert.equal(await value('Position Y'), 240);
  await button('Undo').click(); assert.equal(await value('Position X'), 60);
  await align('right'); assert.equal(await value('Position X'), 80);
  await align('bottom'); assert.equal(await value('Position Y'), 320);
  await align('center'); assert.equal(await value('Position X'), 60);
  await align('middle'); assert.equal(await value('Position Y'), 240);
  await page.getByLabel('Rotation', { exact: true }).fill('15');
  await page.getByLabel('Scale', { exact: true }).fill('1');
  await align('right'); assert.equal(await value('Position X'), 103.38);
  await button('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload(); await button('Timeline visual Binary Tree').click();
  assert.equal(await value('Width'), 240); assert.equal(await value('Height'), 160); assert.equal(await value('Rotation'), 15);
  assert.equal(await value('Position X'), 103.38);
});

test('visual track Hide, Lock and Solo compose safely and persist independently of clip settings', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Layers.', goal: 'Layers', seconds: 4, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'Layers.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  await page.getByRole('button', { name: 'Add Binary Tree', exact: true }).click();
  await page.getByRole('button', { name: 'Add Counter', exact: true }).click();
  const control = (name) => page.getByRole('button', { name, exact: true });
  const tree = control('Select visual Binary Tree'), counter = control('Select visual Counter');
  assert.equal(await control('Visual 02 Visibility').isEnabled(), true);
  await control('Visual 02 Visibility').click();
  assert.equal(await counter.count(), 0); assert.equal(await tree.count(), 1);
  await control('Undo').click(); assert.equal(await counter.count(), 1);
  await control('Redo').click(); assert.equal(await counter.count(), 0);
  await control('Visual 02 Visibility').click();
  await control('Visual 02 Solo').click();
  assert.equal(await tree.count(), 0); assert.equal(await counter.count(), 1);
  await control('Visual 01 Solo').click(); assert.equal(await tree.count(), 1);
  await control('Visual 02 Visibility').click(); assert.equal(await counter.count(), 0);
  await control('Undo').click(); assert.equal(await counter.count(), 1);
  await control('Visual 01 Solo').click(); assert.equal(await tree.count(), 0);
  await control('Visual 02 Solo').click(); assert.equal(await tree.count(), 1);
  await control('Timeline visual Counter').click();
  await control('Next frame').click();
  await control('Visual 02 Lock').click();
  assert.equal(await page.getByLabel('Position X', { exact: true }).isDisabled(), true);
  assert.equal(await page.getByLabel('Visual track', { exact: true }).isDisabled(), true);
  for (const name of ['Split', 'Duplicate', 'Delete']) assert.equal(await control(name).isDisabled(), true);
  const box = await counter.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
  assert.equal(await page.getByLabel('Position X', { exact: true }).inputValue(), '60');
  const edge = await page.getByRole('slider', { name: 'End of Counter', exact: true }).boundingBox();
  const sourceLane = await page.getByLabel('Visual track Visual 02', { exact: true }).boundingBox();
  await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2); await page.mouse.down();
  await page.mouse.move(edge.x + edge.width / 2 - sourceLane.width / 4, edge.y + edge.height / 2, { steps: 5 }); await page.mouse.up();
  await control('Timing').click();
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '60');
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).isDisabled(), true);
  await control('Source Code').click();
  assert.equal(await page.getByLabel('HTML / SVG / JavaScript', { exact: true }).isDisabled(), true);
  await control('Project Visuals').click();
  assert.equal(await control('Visible Counter').isDisabled(), true);
  assert.equal(await control('Locked Counter').isDisabled(), true);
  await control('Gallery').click();
  await control('Timeline visual Binary Tree').click();
  const membership = page.getByLabel('Visual track', { exact: true });
  assert.equal(await membership.locator('option').filter({ hasText: 'Visual 02' }).isDisabled(), true);
  const clip = await control('Timeline visual Binary Tree').boundingBox();
  const lane = await page.getByLabel('Visual track Visual 02', { exact: true }).boundingBox();
  await page.mouse.move(clip.x + clip.width / 2, clip.y + clip.height / 2); await page.mouse.down();
  await page.mouse.move(clip.x + clip.width / 2, lane.y + lane.height / 2, { steps: 5 }); await page.mouse.up();
  assert.equal(await membership.locator('option:checked').textContent(), 'Visual 01');
  await control('Visual 01 Solo').click(); await control('Visual 02 Visibility').click();
  await control('Save project').click(); await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload(); await control('Timeline visual Binary Tree').waitFor();
  assert.equal(await tree.count(), 1); assert.equal(await counter.count(), 0);
  assert.equal(await control('Visual 02 Lock').getAttribute('aria-pressed'), 'true');
  assert.equal(await control('Visual 02 Visibility').getAttribute('aria-pressed'), 'false');
  assert.equal(await control('Visual 01 Solo').getAttribute('aria-pressed'), 'true');
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.equal(saved.visuals.length, 2);
  assert.ok(saved.visuals.every((visual) => visual.visible && !visual.locked));
  assert.deepEqual(saved.tracks.map((track) => [track.visible !== false, Boolean(track.locked), Boolean(track.solo)]),
    [[true, false, true], [false, true, false]]);
  await control('Visual 01 Solo').click(); await control('Visual 02 Visibility').click(); await control('Visual 02 Lock').click();
  await control('Timeline visual Counter').click(); await control('Lock').click();
  await control('Visual 02 Lock').click(); await control('Visual 02 Lock').click();
  assert.equal(await control('Unlock').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByLabel('Position X', { exact: true }).isDisabled(), true);
});

test('timeline Snap aligns clips and edges and supports Alt bypass, zoom and undo', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'First.', goal: 'First', seconds: 10, background: '', manim: '', web: '' },
    { ending: 'Second.', goal: 'Second', seconds: 10, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text()); return response.json();
  };
  let draft = await post('', { content: 'First. Second.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const snap = page.getByRole('region', { name: 'Project timeline', exact: true }).getByRole('button', { name: 'Snap', exact: true });
  await snap.waitFor();
  assert.equal(await snap.isEnabled(), true);
  await snap.click();
  assert.equal(await page.getByRole('button', { name: 'Undo', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: 'Save project', exact: true }).isDisabled(), true);
  await snap.click();
  await page.getByRole('button', { name: 'Add Counter', exact: true }).click();
  await page.getByRole('button', { name: 'Timing', exact: true }).click();
  await page.getByLabel('Start frame', { exact: true }).fill('100');
  await page.getByLabel('Duration frames', { exact: true }).fill('20');
  await snap.click();
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  async function drag(part, delta, alt = false, guide = null, cancel = false) {
    const clip = page.getByRole('button', { name: 'Timeline visual Counter', exact: true });
    const target = part === 'move' ? clip : page.getByRole('slider', { name: (part === 'start' ? 'Start' : 'End') + ' of Counter', exact: true });
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    const lane = await page.getByLabel('Visual track Visual 01', { exact: true }).boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + delta * lane.width / 300, y, { steps: 8 });
    if (guide) assert.match(await page.getByLabel('Snap target', { exact: true }).textContent(), guide);
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
    if (alt) await page.keyboard.up('Alt');
    assert.equal(await page.getByLabel('Snap target', { exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Timing', exact: true }).click();
  }
  const start = page.getByLabel('Start frame', { exact: true });
  const duration = page.getByLabel('Duration frames', { exact: true });
  await drag('move', 49, false, /Scene boundary/, true);
  assert.equal(await start.inputValue(), '100');
  await drag('move', 49, false, /Scene boundary/);
  assert.equal(await start.inputValue(), '150');
  await undo.click();
  assert.equal(await start.inputValue(), '100');
  await drag('move', 49, true);
  assert.equal(await start.inputValue(), '149');
  await undo.click();
  await snap.click();
  await drag('move', 49);
  assert.equal(await start.inputValue(), '149');
  await undo.click();
  await snap.click();
  await drag('end', 29, false, /Scene boundary/);
  assert.equal(await duration.inputValue(), '50');
  await undo.click();
  await page.getByLabel('Duration frames', { exact: true }).fill('80');
  await drag('start', 49, false, /Scene boundary/);
  assert.equal(await start.inputValue(), '150');
  assert.equal(await duration.inputValue(), '30');
  await undo.click();
  await page.getByLabel('Duration frames', { exact: true }).fill('20');
  await page.getByRole('slider', { name: 'Timeline zoom', exact: true }).fill('3');
  await drag('move', 49);
  assert.equal(await start.inputValue(), '149');
  await undo.click();
  await page.getByRole('button', { name: 'Fit timeline', exact: true }).click();
  await page.getByRole('button', { name: 'Timeline scene 2: Scene 2', exact: true }).click();
  await page.getByRole('button', { name: 'Next frame', exact: true }).click();
  await drag('move', 50.8, false, /Playhead/);
  assert.equal(await start.inputValue(), '151');
  assert.equal(await page.getByLabel('Project timecode').textContent(), '00:10:01');
  await page.getByRole('button', { name: 'Add Array', exact: true }).click();
  await page.getByRole('button', { name: 'Timing', exact: true }).click();
  await start.fill('200');
  await duration.fill('20');
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).click();
  await drag('move', 68, false, /Clip edge/);
  assert.equal(await start.inputValue(), '220');
  await undo.click();
  assert.equal(await start.inputValue(), '151');
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await start.inputValue(), '152');
  await undo.click();
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  assert.equal(await snap.getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).click();
  await page.getByRole('button', { name: 'Timing', exact: true }).click();
  assert.equal(await start.inputValue(), '151');
  assert.equal(await duration.inputValue(), '20');
});

test('editor Undo/Redo groups commands, field edits and gestures and retains the saved revision', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'Count.', goal: 'Count', seconds: 4, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text());
    return response.json();
  };
  let draft = await post('', { content: 'Count.', inputType: 'script', preset: 'explainer', audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  const clip = page.getByRole('button', { name: 'Timeline visual Counter', exact: true });
  const copy = page.getByRole('button', { name: 'Timeline visual Counter (copy)', exact: true });
  const x = page.getByLabel('Position X', { exact: true });
  await undo.waitFor();
  assert.equal(await undo.isDisabled(), true);
  await page.getByRole('button', { name: 'Add Counter', exact: true }).click();
  assert.equal(await undo.isEnabled(), true);
  await undo.click();
  assert.equal(await clip.count(), 0);
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await redo.click();
  const name = page.getByLabel('Visual name', { exact: true });
  await name.fill('Temporary');
  await name.press('Control+z');
  assert.equal(await redo.isDisabled(), true);
  await name.fill('Counter');
  await page.getByRole('heading', { name: 'Video project', exact: true }).click();
  await page.getByRole('button', { name: 'Reference Database', exact: true }).click();
  await undo.click();
  assert.equal(await page.getByRole('button', { name: 'Reference Database', exact: true }).getAttribute('aria-pressed'), 'false');
  await redo.click();
  assert.equal(await page.getByRole('button', { name: 'Reference Database', exact: true }).getAttribute('aria-pressed'), 'true');
  await undo.click();
  await page.locator('.scene-editor-canvas').click({ position: { x: 5, y: 5 } });
  await page.getByLabel('Scene name', { exact: true }).fill('Edited scene');
  await undo.click();
  assert.equal(await page.getByLabel('Scene name', { exact: true }).inputValue(), 'Scene 1');
  await redo.click();
  assert.equal(await page.getByLabel('Scene name', { exact: true }).inputValue(), 'Edited scene');
  await undo.click();
  await clip.click();
  await page.getByRole('button', { name: 'Source Code', exact: true }).click();
  const source = page.getByLabel('HTML / SVG / JavaScript', { exact: true });
  const originalSource = await source.inputValue();
  await source.fill('<div>Edited source</div>');
  await undo.click();
  assert.equal(await source.inputValue(), originalSource);
  await redo.click();
  assert.equal(await source.inputValue(), '<div>Edited source</div>');
  await undo.click();
  await page.getByRole('button', { name: 'Transform', exact: true }).click();
  await x.fill('');
  await x.pressSequentially('125');
  await undo.click();
  assert.equal(await x.inputValue(), '60');
  await redo.click();
  assert.equal(await x.inputValue(), '125');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Control+z');
  assert.equal(await x.inputValue(), '60');
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await x.inputValue(), '125');
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await undo.click();
  assert.equal(await copy.count(), 0);
  assert.equal(await page.getByRole('textbox', { name: /^Track name / }).count(), 1);
  await redo.click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await undo.click();
  assert.equal(await copy.count(), 1);
  await redo.click();
  assert.equal(await copy.count(), 0);
  await undo.click();
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await undo.click();
  assert.equal(await copy.count(), 0);
  assert.equal(await x.inputValue(), '125');
  await x.fill('80');
  await page.getByRole('heading', { name: 'Video project', exact: true }).click();
  assert.equal(await redo.isDisabled(), true);
  async function canvasDrag(cancel = false) {
    const canvas = await page.locator('.scene-editor-canvas').boundingBox();
    const visual = await page.getByRole('button', { name: 'Select visual Counter', exact: true }).boundingBox();
    await page.mouse.move(visual.x + visual.width / 2, visual.y + visual.height / 2);
    await page.mouse.down();
    await page.mouse.move(visual.x + visual.width / 2 + canvas.width / 10, visual.y + visual.height / 2, { steps: 8 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  await canvasDrag();
  assert.equal(await x.inputValue(), '116');
  await undo.click();
  assert.equal(await x.inputValue(), '80');
  await canvasDrag(true);
  assert.equal(await x.inputValue(), '80');
  assert.equal(await redo.isEnabled(), true);
  await redo.click();
  assert.equal(await x.inputValue(), '116');
  await page.getByRole('button', { name: '+ Track', exact: true }).click();
  const clipBox = await clip.boundingBox();
  const targetTrack = await page.getByLabel('Visual track Visual 02', { exact: true }).boundingBox();
  await page.mouse.move(clipBox.x + clipBox.width / 2, clipBox.y + clipBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(clipBox.x + clipBox.width / 2, targetTrack.y + targetTrack.height / 2, { steps: 8 });
  await page.mouse.up();
  const membership = page.getByLabel('Visual track', { exact: true });
  assert.equal(await membership.locator('option:checked').textContent(), 'Visual 02');
  await undo.click();
  assert.equal(await membership.locator('option:checked').textContent(), 'Visual 01');
  await redo.click();
  assert.equal(await membership.locator('option:checked').textContent(), 'Visual 02');
  await undo.click();
  await undo.click();
  assert.equal(await page.getByRole('textbox', { name: /^Track name / }).count(), 1);
  await page.getByRole('button', { name: 'Timing', exact: true }).click();
  const edge = await page.getByRole('slider', { name: 'End of Counter', exact: true }).boundingBox();
  const lane = await page.getByLabel('Visual track Visual 01', { exact: true }).boundingBox();
  await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
  await page.mouse.down();
  await page.mouse.move(edge.x + edge.width / 2 - lane.width / 4, edge.y + edge.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Timing', exact: true }).click();
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '45');
  await undo.click();
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '60');
  await redo.click();
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '45');
  await page.getByRole('slider', { name: 'End of Counter', exact: true }).focus();
  await page.keyboard.press('Control+z');
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '60');
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '45');
  await page.getByRole('button', { name: 'Next frame', exact: true }).click();
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  const splitClip = page.getByRole('button', { name: 'Timeline visual Counter (split)', exact: true });
  assert.equal(await splitClip.count(), 1);
  await undo.click();
  assert.equal(await splitClip.count(), 0);
  assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), '45');
  await redo.click();
  assert.equal(await splitClip.count(), 1);
  await undo.click();
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  await clip.click();
  assert.equal(await undo.isDisabled(), true);
  assert.equal(await redo.isDisabled(), true);
  assert.equal(await x.inputValue(), '116');
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.equal(saved.visuals[0].durationFrames, 45);
  assert.equal(saved.tracks.length, 1);
});

test('timeline splits, duplicates and deletes preserve independent saved clips and animation', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'First.', goal: 'Introduce', seconds: 2, background: '', manim: '', web: '' },
    { ending: 'Second.', goal: 'Continue', seconds: 2, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text());
    return response.json();
  };
  let draft = await post('', { content: 'First. Second.', inputType: 'script', preset: 'explainer',
    audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  const split = page.getByRole('button', { name: 'Split', exact: true });
  await split.waitFor();
  assert.equal(await split.isDisabled(), true);
  await page.getByRole('button', { name: 'Add Counter', exact: true }).click();
  assert.equal(await split.isDisabled(), true);
  await page.getByRole('button', { name: 'Timing', exact: true }).click();
  await page.getByLabel('Start frame', { exact: true }).fill('15');
  await page.getByLabel('Duration frames', { exact: true }).fill('45');
  await page.getByLabel('Source in frame', { exact: true }).fill('4');
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  const original = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  await page.getByRole('button', { name: 'Timeline scene 2: Scene 2', exact: true }).click();
  await split.click();
  await page.frameLocator('iframe[title="Counter (split) layer"]').locator('output').filter({ hasText: /^19$/ }).waitFor();
  assert.equal(await split.isDisabled(), true);
  await page.getByRole('button', { name: 'Previous frame', exact: true }).click();
  await page.frameLocator('iframe[title="Counter layer"]').locator('output').filter({ hasText: /^18$/ }).waitFor();
  assert.equal(await split.isDisabled(), true);
  await page.getByRole('button', { name: 'Next frame', exact: true }).click();
  await page.getByRole('slider', { name: 'Project playhead', exact: true }).focus();
  await page.keyboard.press('End');
  await split.click();
  await page.frameLocator('iframe[title="Counter (split) (split) layer"]').locator('output').filter({ hasText: /^48$/ }).waitFor();
  assert.equal(await split.isDisabled(), true);
  await page.getByRole('button', { name: 'Timeline visual Counter (split)', exact: true }).click();
  await page.getByRole('button', { name: 'Next frame', exact: true }).click();
  assert.equal(await split.isEnabled(), true);
  await page.getByRole('button', { name: 'Lock', exact: true }).click();
  assert.equal(await split.isDisabled(), true);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.getByLabel('Position X', { exact: true }).fill('55');
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Timeline visual Counter (split)', exact: true }).click();
  await page.frameLocator('iframe[title="Counter (split) layer"]').locator('output').filter({ hasText: /^19$/ }).waitFor();
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.equal(new Set(saved.visuals.map(({ id }) => id)).size, 3);
  assert.equal(saved.visuals[0].id, original.visuals[0].id);
  assert.deepEqual(saved.visuals.map(({ startFrame, durationFrames, sourceInFrame }) => [startFrame, durationFrames, sourceInFrame]),
    [[15, 15, 4], [30, 29, 19], [59, 1, 48]]);
  assert.deepEqual(saved.visuals.map(({ x }) => x), [60, 55, 60]);
  assert.ok(saved.visuals.every((visual) => visual.source === original.visuals[0].source && visual.trackId === original.tracks[0].id));

  const duplicate = page.getByRole('button', { name: 'Duplicate', exact: true });
  const remove = page.getByRole('button', { name: 'Delete', exact: true });
  assert.equal(await duplicate.isEnabled(), true);
  await duplicate.click();
  assert.equal(await page.getByLabel('Visual name', { exact: true }).inputValue(), 'Counter (split) (copy)');
  await page.getByLabel('Position X', { exact: true }).fill('90');
  await page.getByRole('button', { name: 'Lock', exact: true }).click();
  assert.equal(await duplicate.isDisabled(), true);
  assert.equal(await remove.isDisabled(), true);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Timeline visual Counter (split) (copy)', exact: true }).click();
  await page.frameLocator('iframe[title="Counter (split) (copy) layer"]').locator('output').filter({ hasText: /^19$/ }).waitFor();
  const copied = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  const copy = copied.visuals.find(({ name }) => name === 'Counter (split) (copy)');
  assert.equal(copied.visuals.length, 4);
  assert.notEqual(copy.id, saved.visuals[1].id);
  assert.notEqual(copy.trackId, saved.visuals[1].trackId);
  assert.equal(copied.tracks.length, 2);
  assert.deepEqual([copy.startFrame, copy.durationFrames, copy.sourceInFrame], [30, 29, 19]);
  assert.equal(copy.source, saved.visuals[1].source);
  assert.equal(copy.x, 90);
  assert.equal(copied.visuals.find(({ id }) => id === saved.visuals[1].id).x, 55);
  await remove.click();
  assert.equal(await page.getByRole('button', { name: 'Timeline visual Counter (split) (copy)', exact: true }).count(), 0);
  assert.equal(await duplicate.isDisabled(), true);
  assert.equal(await remove.isDisabled(), true);
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  const deleted = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.deepEqual(deleted.visuals, saved.visuals);
  assert.deepEqual(deleted.scenes, saved.scenes);
  assert.deepEqual(deleted.tracks, copied.tracks);
});

test('global visual stays mounted across scenes and persists timing and independent tracks', { skip: !chrome }, async (t) => {
  const url = await serve(t, async () => ({ scenes: [
    { ending: 'First.', goal: 'Introduce', seconds: 2, background: '', manim: '', web: '' },
    { ending: 'Second.', goal: 'Continue', seconds: 2, background: '', manim: '', web: '' },
  ] }));
  const post = async (path, body) => {
    const response = await fetch(url + '/api/video-drafts' + path, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.ok(response.ok, await response.clone().text());
    return response.json();
  };
  let draft = await post('', { content: 'First. Second.', inputType: 'script', preset: 'explainer',
    audience: 'Beginners', language: 'English', duration: 60 });
  const path = '/' + draft.id;
  draft = await post(path + '/approve', { revision: draft.revision, script: draft.script });
  draft = await post(path + '/scenes', { revision: draft.revision });
  await post(path + '/open-editor', {});
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url + '/scene-editor?project=' + draft.id);
  await page.getByRole('button', { name: 'Add Counter', exact: true }).click();
  const runtime = page.frameLocator('iframe[title="Counter layer"]');
  await runtime.locator('output').filter({ hasText: /^0$/ }).waitFor();
  await runtime.locator('body').evaluate(() => { window.continuityToken = 'same runtime'; });
  await page.getByRole('button', { name: 'Timeline scene 2: Scene 2', exact: true }).click();
  await runtime.locator('output').filter({ hasText: /^30$/ }).waitFor();
  assert.equal(await runtime.locator('body').evaluate(() => window.continuityToken), 'same runtime');
  await page.getByRole('button', { name: 'Previous frame', exact: true }).click();
  await runtime.locator('output').filter({ hasText: /^29$/ }).waitFor();
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).click();
  await page.getByRole('button', { name: 'Timing', exact: true }).click();
  await page.getByLabel('Duration frames', { exact: true }).fill('40');
  await page.getByLabel('Start frame', { exact: true }).fill('15');
  await page.getByLabel('Source in frame', { exact: true }).fill('4');
  await page.getByRole('button', { name: '+ Track', exact: true }).click();
  await page.getByLabel('Visual track', { exact: true }).selectOption({ label: 'Visual 02' });
  await page.getByLabel('Track name Visual 02', { exact: true }).fill('Shared visuals');
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).click();
  await runtime.locator('output').filter({ hasText: /^4$/ }).waitFor();
  await page.getByRole('button', { name: 'Timeline scene 2: Scene 2', exact: true }).click();
  await runtime.locator('output').filter({ hasText: /^19$/ }).waitFor();
  await page.getByRole('slider', { name: 'Project playhead' }).focus();
  await page.keyboard.press('End');
  assert.equal(await page.locator('iframe[title="Counter layer"]').count(), 0);
  for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getByRole('slider', { name: 'Project playhead' }).getAttribute('aria-valuenow'), '55');
  assert.equal(await page.locator('iframe[title="Counter layer"]').count(), 0);
  await page.keyboard.press('ArrowLeft');
  await runtime.locator('output').filter({ hasText: /^43$/ }).waitFor();
  const saved = await (await fetch(url + '/api/editor-projects/' + draft.id)).json();
  assert.equal(saved.visuals[0].startFrame, 15);
  assert.equal(saved.visuals[0].durationFrames, 40);
  assert.equal(saved.visuals[0].sourceInFrame, 4);
  assert.equal(saved.visuals[0].trackId, saved.tracks[1].id);
  assert.equal(saved.tracks[1].name, 'Shared visuals');

  async function gesture(part, frames, cancel = false) {
    const clip = page.getByRole('button', { name: 'Timeline visual Counter', exact: true });
    const target = part === 'move' ? clip : page.getByRole('slider', { name: (part === 'start' ? 'Start' : 'End') + ' of Counter', exact: true });
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    const lane = await page.getByLabel('Visual track Shared visuals', { exact: true }).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + frames * lane.width / 60, y, { steps: 8 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  async function timing(start, duration) {
    await page.getByRole('button', { name: 'Timing', exact: true }).click();
    assert.equal(await page.getByLabel('Start frame', { exact: true }).inputValue(), String(start));
    assert.equal(await page.getByLabel('Duration frames', { exact: true }).inputValue(), String(duration));
    assert.equal(await page.getByLabel('Source in frame', { exact: true }).inputValue(), '4');
  }
  await gesture('move', -10);
  await timing(5, 40);
  await gesture('end', 10);
  await timing(5, 50);
  await gesture('start', -5);
  await timing(0, 55);
  await gesture('end', 100);
  await timing(0, 60);
  await gesture('start', 100);
  await timing(59, 1);
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).focus();
  await page.keyboard.press('ArrowLeft');
  await timing(58, 1);
  await gesture('move', -5, true);
  await timing(58, 1);
  await page.getByLabel('Start frame', { exact: true }).fill('5');
  await page.getByLabel('Duration frames', { exact: true }).fill('20');
  await page.getByRole('slider', { name: 'Timeline zoom', exact: true }).fill('3');
  await page.locator('.scene-timeline-scroll').evaluate((element) => { element.scrollLeft = 400; });
  await gesture('move', 5);
  await timing(10, 20);
  await page.getByRole('button', { name: 'Transform', exact: true }).click();
  await page.getByRole('button', { name: 'Lock', exact: true }).click();
  await gesture('move', -3);
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await timing(10, 20);
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).click();
  await timing(10, 20);
  await page.getByRole('button', { name: 'Transform', exact: true }).click();
  await moveToTrack('Visual track Visual 01');
  assert.equal(await page.getByLabel('Visual track', { exact: true }).inputValue(), saved.tracks[1].id);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  async function moveToTrack(label, deltaFrames = 0, cancel = false) {
    const clip = page.getByRole('button', { name: 'Timeline visual Counter', exact: true });
    await clip.scrollIntoViewIfNeeded();
    const box = await clip.boundingBox();
    const target = await page.getByLabel(label, { exact: true }).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + deltaFrames * target.width / 60, target.y + target.height / 2, { steps: 8 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  await moveToTrack('Visual track Visual 01');
  assert.equal(await page.getByLabel('Visual track', { exact: true }).inputValue(), saved.tracks[0].id);
  await timing(10, 20);
  await moveToTrack('Visual track Shared visuals', 5, true);
  assert.equal(await page.getByLabel('Visual track', { exact: true }).inputValue(), saved.tracks[0].id);
  await timing(10, 20);
  await moveToTrack('Voiceover track', 5);
  assert.equal(await page.getByLabel('Visual track', { exact: true }).inputValue(), saved.tracks[0].id);
  await timing(10, 20);
  await moveToTrack('Visual track Shared visuals', 5);
  assert.equal(await page.getByLabel('Visual track', { exact: true }).inputValue(), saved.tracks[1].id);
  await timing(15, 20);
  await page.getByRole('button', { name: 'Save project', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Timeline visual Counter', exact: true }).click();
  assert.equal(await page.getByLabel('Visual track', { exact: true }).inputValue(), saved.tracks[1].id);
  await timing(15, 20);
});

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
