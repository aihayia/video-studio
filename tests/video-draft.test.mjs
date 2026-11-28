import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

import { createPreviewServer } from '../scripts/preview-editor.mjs';
import { generateVideoDraft } from '../scripts/video-draft-ai.mjs';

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

function oneSecondWave() {
  const wave = Buffer.alloc(44 + 16000);
  wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4);
  wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28);
  wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34);
  wave.write('data', 36); wave.writeUInt32LE(16000, 40);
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

test('the AI adapter requests research with citations and structured script output', async (t) => {
  const original = { OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    VIDEO_STUDIO_OPENAI_MODEL: process.env.VIDEO_STUDIO_OPENAI_MODEL };
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.OPENAI_API_KEY = 'placeholder';
  process.env.VIDEO_STUDIO_OPENAI_MODEL = 'test-model';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const request = JSON.parse(options.body);
    assert.equal(request.store, false);
    assert.equal(request.model, 'test-model');
    assert.deepEqual(JSON.parse(request.input), { content: 'Hash tables' });
    const part = { type: 'output_text' };
    if (request.tools) {
      assert.deepEqual(request.tools, [{ type: 'web_search' }]);
      part.text = 'Show an example.';
      part.annotations = [{ type: 'url_citation', url: 'https://example.com/reference', title: 'References' }];
    } else {
      assert.equal(request.text.format.type, 'json_schema');
      assert.deepEqual(request.text.format.schema.required, ['script']);
      part.text = '{"script":"A draft."}';
    }
    return Response.json({ status: 'completed', output: [
      { type: 'reasoning' }, { type: 'message', content: [part] },
    ] });
  });
  const input = { content: 'Hash tables' };
  assert.deepEqual(await generateVideoDraft('research', input),
    { direction: 'Show an example.', sources: [{ url: 'https://example.com/reference', title: 'References' }] });
  assert.deepEqual(await generateVideoDraft('script', input), { script: 'A draft.' });
});

const chrome = process.env.VIDEO_STUDIO_CHROME;
test('New video takes pasted content through script approval and an editable scene plan', { skip: !chrome }, async (t) => {
  const url = await serve(t, async (stage, draft) => {
    if (stage === 'research') return { direction: 'Use a concrete example.',
      sources: [{ url: 'https://example.com/source', title: 'Example source' }] };
    if (stage === 'script') return { script: 'This is the draft.' };
    assert.equal(draft.approvedScript, 'Show the result. Explain it.');
    return { scenes: [
      { ending: 'result.', goal: 'Show a result', seconds: 0.5, background: 'Dark', manim: 'Draw it', web: '' },
      { ending: 'it.', goal: 'Explain the result', seconds: 4, background: 'Dark', manim: '', web: 'Add labels' },
    ] };
  }, {
    listNarrationVoices: async () => [{ id: 'kokoro', label: 'Kokoro', language: 'English', available: true }],
    synthesizeNarration: async () => oneSecondWave(),
  });
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByRole('link', { name: 'New video' }).click();
  await page.getByLabel('Your content').fill('Explain a binary search.');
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
});
