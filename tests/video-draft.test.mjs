import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

import { createPreviewServer } from '../scripts/preview-editor.mjs';
import { generateVideoDraft } from '../scripts/video-draft-ai.mjs';

async function serve(t, generateDraft) {
  const directory = await mkdtemp(join(tmpdir(), 'video-drafts-'));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const server = createPreviewServer({ videoDraftDirectory: directory, generateDraft }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((done) => {
    server.close(done);
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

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
      { ending: 'result.', goal: 'Show a result', seconds: 2, background: 'Dark', manim: 'Draw it', web: '' },
      { ending: 'it.', goal: 'Explain the result', seconds: 4, background: 'Dark', manim: '', web: 'Add labels' },
    ] };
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
  await page.reload();
  assert.equal(await scene.getByLabel('Live web').inputValue(), 'Animate the labels');
  assert.equal(await page.getByRole('group', { name: 'Scene 1' }).getByLabel('Manim').inputValue(), 'Draw it');
});
