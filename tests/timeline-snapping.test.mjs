import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectTimelineSnapTargets, snapClipToTargets } from '../editor/timeline-snapping.mjs';

test('snap targets exclude the edited clip, deduplicate frames and prioritize the playhead', () => {
  assert.deepEqual(collectTimelineSnapTargets({ total: 100, playhead: 50, excludeId: 'edited',
    ranges: [{ start: 0, end: 50 }, { start: 50, end: 100 }],
    visuals: [{ id: 'edited', startFrame: 9, durationFrames: 10 }, { id: 'other', startFrame: 20, durationFrames: 30 }] }),
  [{ frame: 0, type: 'scene' }, { frame: 20, type: 'clip-edge' }, { frame: 50, type: 'playhead' }, { frame: 100, type: 'scene' }]);
});

test('move snaps either edge, honors pixel radius and evaluates fractional positions before rounding', () => {
  const target = { frame: 70, type: 'clip-edge' };
  assert.deepEqual(snapClipToTargets({ startFrame: 49, durationFrames: 20 }, 'move', [target], 2, 100),
    { patch: { startFrame: 50, durationFrames: 20 }, target });
  assert.equal(snapClipToTargets({ startFrame: 49, durationFrames: 20 }, 'move', [target], 8, 100).target, null);
  const fractional = snapClipToTargets({ startFrame: 10.4, durationFrames: 20 }, 'move', [{ frame: 11, type: 'scene' }], 12, 100);
  assert.equal(fractional.patch.startFrame, 11);
  assert.equal(fractional.target.frame, 11);
  assert.equal(snapClipToTargets({ startFrame: 10, durationFrames: 20 }, 'move', [{ frame: 13, type: 'scene' }], 3, 100).target, null);
});

test('edge snapping preserves opposite edges, rejects invalid cuts and resolves ties deterministically', () => {
  const target = { frame: 10, type: 'scene' };
  assert.deepEqual(snapClipToTargets({ startFrame: 9, durationFrames: 20 }, 'start', [target], 2, 100).patch, { startFrame: 10, durationFrames: 19 });
  assert.deepEqual(snapClipToTargets({ startFrame: 0, durationFrames: 9 }, 'end', [target], 2, 100).patch, { startFrame: 0, durationFrames: 10 });
  assert.equal(snapClipToTargets({ startFrame: 9, durationFrames: 1 }, 'start', [target], 2, 100).target, null);
  assert.equal(snapClipToTargets({ startFrame: 80, durationFrames: 20 }, 'move', [{ frame: 81, type: 'playhead' }], 1, 100).target, null);
  const tied = snapClipToTargets({ startFrame: 9, durationFrames: 20 }, 'move', [{ frame: 8, type: 'scene' }, { frame: 30, type: 'playhead' }], 2, 100);
  assert.equal(tied.target.type, 'playhead');
  assert.equal(tied.patch.startFrame, 10);
});
