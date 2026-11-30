import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createPreviewServer } from '../scripts/preview-editor.mjs';
import { reorderVisualTracks } from '../editor/visual-instances.mjs';
import * as visualInstances from '../editor/visual-instances.mjs';

test('empty track deletion protects clips, locks and the last lane, and generated names avoid collisions', () => {
  assert.equal(typeof visualInstances.canDeleteEmptyTrack, 'function');
  const tracks = [{ id: 'a', name: 'Visual 01' }, { id: 'b', name: 'Visual 03', locked: true }, { id: 'c', name: 'Custom' }];
  const visuals = [{ trackId: 'a', visible: false, startFrame: 999 }];
  assert.equal(visualInstances.canDeleteEmptyTrack(tracks, visuals, 'a'), false);
  assert.equal(visualInstances.canDeleteEmptyTrack(tracks, visuals, 'b'), false);
  assert.equal(visualInstances.canDeleteEmptyTrack(tracks, visuals, 'c'), true);
  assert.equal(visualInstances.canDeleteEmptyTrack(tracks, visuals, 'missing'), false);
  assert.equal(visualInstances.canDeleteEmptyTrack([tracks[2]], [], 'c'), false);
  assert.equal(visualInstances.nextVisualTrackName([tracks[0], tracks[1]]), 'Visual 04');
  assert.equal(visualInstances.nextVisualTrackName([]), 'Visual 01');
  assert.deepEqual(tracks.map(({ id }) => id), ['a', 'b', 'c']);
});

test('track reorder keeps records stable, leaves inputs unchanged and respects boundaries', () => {
  const tracks = [{ id: 'a', locked: true }, { id: 'b', visible: false }, { id: 'c', solo: true }];
  const moved = reorderVisualTracks(tracks, 'a', 'up');
  assert.deepEqual(moved.map(({ id }) => id), ['b', 'a', 'c']);
  assert.equal(moved[1], tracks[0]);
  assert.deepEqual(tracks.map(({ id }) => id), ['a', 'b', 'c']);
  assert.deepEqual(reorderVisualTracks(moved, 'a', 'down'), tracks);
  assert.equal(reorderVisualTracks(tracks, 'a', 'down'), tracks);
  assert.equal(reorderVisualTracks(tracks, 'c', 'up'), tracks);
  assert.equal(reorderVisualTracks(tracks, 'missing', 'up'), tracks);
  assert.equal(reorderVisualTracks(tracks, 'b', 'invalid'), tracks);
});

test('legacy visual migration preserves frames, sources and a backup, and global tracks round-trip', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'global-visuals-'));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const id = '12345678-1234-1234-1234-123456789012';
  const folder = join(directory, id, 'editor');
  await mkdir(folder, { recursive: true });
  const original = { schemaVersion: 2, id, revision: 'old-revision', fps: 15, width: 360, height: 640,
    scenes: [{ id: 'first', title: 'First', durationFrames: 15, visualIds: [], state: 'empty' },
      { id: 'second', title: 'Second', durationFrames: 30, visualIds: ['counter'], state: 'draft' }],
    visuals: [{ id: 'counter', sceneId: 'second', name: 'Counter', engine: 'web', mode: 'live', source: '<output>count</output>',
      startFrame: 2, durationFrames: 20, x: 10, y: 20, width: 100, height: 80,
      scale: 1, rotation: 0, opacity: 1, zIndex: 0, visible: true, locked: false }], references: [] };
  const serialized = JSON.stringify(original);
  await writeFile(join(folder, 'editor_project.json'), serialized);
  const server = createPreviewServer({ videoDraftDirectory: directory }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/editor-projects/' + id;
  const responses = await Promise.all([fetch(url), fetch(url)]);
  const project = await responses[0].json();
  assert.equal(project.schemaVersion, 3);
  assert.deepEqual(await responses[1].json(), project);
  assert.equal(project.visuals[0].startFrame, 17);
  assert.equal(project.visuals[0].sourceInFrame, 0);
  assert.equal(project.visuals[0].sceneId, undefined);
  assert.equal(project.visuals[0].source, original.visuals[0].source);
  assert.equal(project.scenes[1].visualIds, undefined);
  assert.equal(project.tracks[0].id, project.visuals[0].trackId);
  assert.notEqual(project.revision, original.revision);
  assert.equal(await readFile(join(folder, 'editor_project.v2.json'), 'utf8'), serialized);
  const save = (patch) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schemaVersion: 3, revision: project.revision, titles: ['First', 'Second'],
      visuals: project.visuals, tracks: project.tracks, ...patch }) });
  const spanning = { ...project.visuals[0], startFrame: 10, durationFrames: 30, sourceInFrame: 4 };
  const response = await save({ visuals: [spanning] });
  assert.equal(response.status, 200, await response.clone().text());
  const saved = await response.json();
  assert.deepEqual(saved.visuals, [spanning]);
  assert.deepEqual(await (await fetch(url)).json(), saved);
  assert.equal((await save({ visuals: [spanning] })).status, 409);
  project.revision = saved.revision;
  assert.equal((await save({ visuals: [{ ...spanning, trackId: 'missing' }] })).status, 400);
  assert.equal((await save({ visuals: [{ ...spanning, startFrame: 44, durationFrames: 2 }] })).status, 400);
  assert.equal((await save({ visuals: [{ ...spanning, sourceInFrame: -1 }] })).status, 400);
  assert.equal((await save({ tracks: [project.tracks[0], project.tracks[0]] })).status, 400);
  assert.equal((await save({ schemaVersion: 2 })).status, 409);
  assert.equal((await save({ visuals: [1] })).status, 400);
  for (const key of ['visible', 'locked', 'solo']) {
    assert.equal((await save({ tracks: [{ ...project.tracks[0], [key]: 'invalid' }] })).status, 400);
  }
  const twoClips = [
    { ...spanning, startFrame: 0, durationFrames: 10 },
    { ...spanning, id: 'svg-clip', name: 'SVG', startFrame: 10, durationFrames: 20, source: '<svg></svg>' },
  ];
  const trackSettings = [{ ...project.tracks[0], visible: false, locked: true, solo: true }];
  const mixed = await save({ visuals: twoClips, tracks: trackSettings });
  assert.equal(mixed.status, 200);
  const mixedProject = await mixed.json();
  assert.deepEqual(mixedProject.visuals, twoClips);
  assert.equal(mixedProject.tracks.length, 1);
  assert.deepEqual(mixedProject.tracks, trackSettings);
  const persisted = JSON.parse(await readFile(join(folder, 'editor_project.json'), 'utf8'));
  assert.deepEqual(persisted, mixedProject);
});

test('invalid legacy migration leaves the original manifest untouched', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'invalid-global-visuals-'));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const id = '12345678-1234-1234-1234-123456789012';
  const folder = join(directory, id, 'editor');
  await mkdir(folder, { recursive: true });
  const original = JSON.stringify({ schemaVersion: 2, id, revision: 'legacy',
    scenes: [{ id: 'one', durationFrames: 15 }], visuals: [{ id: 'bad', sceneId: 'missing' }] });
  await writeFile(join(folder, 'editor_project.json'), original);
  const server = createPreviewServer({ videoDraftDirectory: directory }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/editor-projects/' + id);
  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /migrate/);
  assert.equal(await readFile(join(folder, 'editor_project.json'), 'utf8'), original);
  await assert.rejects(readFile(join(folder, 'editor_project.v2.json')), { code: 'ENOENT' });
});
