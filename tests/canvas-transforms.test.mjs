import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resizeVisual, rotateVisual, alignVisual } from '../editor/canvas-transforms.mjs';
import * as geometry from '../editor/canvas-transforms.mjs';

const visual = { x: 60, y: 240, width: 240, height: 160, scale: 1, rotation: 0 };

test('canvas snapping uses transformed anchors and a strict screen-pixel threshold', () => {
  assert.equal(typeof geometry.snapVisualPosition, 'function');
  const project = { width: 360, height: 640 };
  const moving = { ...visual, id: 'moving' };
  assert.deepEqual(geometry.snapVisualPosition(moving, { x: 5, y: 200 }, [], project, { x: 1, y: 1 }),
    { patch: { x: 0, y: 200 }, guides: [{ axis: 'x', position: 0 }] });
  assert.deepEqual(geometry.snapVisualPosition(moving, { x: 5, y: 200 }, [], project, { x: 2, y: 2 }),
    { patch: { x: 5, y: 200 }, guides: [] });
  assert.equal(geometry.snapVisualPosition(moving, { x: 8, y: 200 }, [], project, { x: 1, y: 1 }).guides.length, 0);
  const rotated = { ...moving, rotation: 90, scale: 2 };
  assert.deepEqual(geometry.snapVisualPosition(rotated, { x: 44, y: 165 }, [], project, { x: 1, y: 1 }),
    { patch: { x: 40, y: 160 }, guides: [{ axis: 'x', position: 0 }, { axis: 'y', position: 0 }] });
});

test('canvas snapping aligns other visuals, ignores self and resolves equal distances consistently', () => {
  const project = { width: 360, height: 640 };
  const moving = { ...visual, id: 'moving', width: 20, height: 20 };
  const other = { ...moving, id: 'other', x: 100, y: 100 };
  const result = geometry.snapVisualPosition(moving, { x: 123, y: 121 }, [other], project, { x: 1, y: 1 });
  assert.deepEqual(result, { patch: { x: 120, y: 120 }, guides: [{ axis: 'x', position: 120 }, { axis: 'y', position: 120 }] });
  assert.deepEqual(geometry.snapVisualPosition(moving, { x: 23, y: 201 }, [moving], project, { x: 1, y: 1 }).guides, []);
  assert.deepEqual(geometry.snapVisualPosition(moving, { x: 5, y: 200 }, [{ ...other, x: 10 }], project, { x: 1, y: 1 }).patch.x, 0);
  assert.deepEqual(geometry.snapVisualPosition(moving, { x: 5, y: 200 }, [], project, { x: 0, y: 1 }),
    { patch: { x: 5, y: 200 }, guides: [] });
});
test('resize preserves opposite anchors and corner aspect ratio', () => {
  assert.deepEqual(resizeVisual(visual, 'south-east', { x: 36, y: 24 }), { x: 60, y: 240, width: 276, height: 184 });
  assert.deepEqual(resizeVisual(visual, 'north-west', { x: -24, y: -16 }), { x: 36, y: 224, width: 264, height: 176 });
  assert.deepEqual(resizeVisual(visual, 'south-east', { x: 24, y: 0 }, true), { x: 60, y: 240, width: 264, height: 176 });
  assert.deepEqual(resizeVisual(visual, 'north-west', { x: 10000, y: 10000 }), { x: 299, y: 399, width: 1, height: 1 });
});
test('resize compensates for existing rotation and scale', () => {
  assert.deepEqual(resizeVisual({ ...visual, rotation: 90, scale: 2 }, 'east', { x: 0, y: 48 }),
    { x: 48, y: 264, width: 264, height: 160 });
  assert.deepEqual(resizeVisual({ ...visual, rotation: 90, scale: 1.5 }, 'east', { x: 0, y: 36 }),
    { x: 48, y: 258, width: 264, height: 160 });
});
test('rotation follows pointer angle and supports 15-degree snapping', () => {
  assert.deepEqual(rotateVisual(visual, { x: 180, y: 220 }, { x: 280, y: 320 }), { rotation: 90 });
  const angle = 7 * Math.PI / 180;
  assert.deepEqual(rotateVisual(visual, { x: 180, y: 220 }, { x: 180 + 100 * Math.cos(angle), y: 320 + 100 * Math.sin(angle) }, true), { rotation: 90 });
  assert.deepEqual(rotateVisual(visual, { x: 180, y: 220 }, { x: 180, y: 320 }), { rotation: 0 });
});

test('click-only transforms preserve exact values and invalid resize inputs are ignored', () => {
  const exact = { ...visual, x: 60.123, y: 240.456, rotation: 375 };
  assert.deepEqual(resizeVisual(exact, 'east', { x: 0, y: 0 }), { x: 60.123, y: 240.456, width: 240, height: 160 });
  assert.deepEqual(rotateVisual(exact, { x: 180, y: 220 }, { x: 180, y: 220 }, true), { rotation: 375 });
  assert.equal(resizeVisual({ ...visual, width: 0 }, 'east', { x: 10, y: 0 }), null);
  assert.equal(resizeVisual({ ...visual, scale: 0 }, 'east', { x: 10, y: 0 }), null);
});

test('alignment uses transformed bounds and changes only the requested axis', () => {
  const project = { width: 360, height: 640 };
  const rotated = { ...visual, scale: 2, rotation: 90 };
  for (const [action, expected] of Object.entries({ left: { x: 40 }, right: { x: 80 }, center: { x: 60 },
    top: { y: 160 }, bottom: { y: 320 }, middle: { y: 240 } })) assert.deepEqual(alignVisual(rotated, action, project), expected);
  assert.deepEqual(alignVisual({ ...visual, rotation: 15 }, 'right', project), { x: 103.38 });
  assert.deepEqual(alignVisual({ ...visual, scale: 3 }, 'left', project), { x: 240 });
  assert.equal(alignVisual({ ...visual, scale: 0 }, 'left', project), null);
  assert.equal(alignVisual(visual, 'unknown', project), null);
});
