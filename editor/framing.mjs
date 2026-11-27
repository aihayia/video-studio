export function normalizeKeyframes(keyframes, scene) {
  if (!Array.isArray(keyframes) || keyframes.length !== 2) return;
  if (!keyframes.every((key) => key && Number.isInteger(key.frame) &&
    key.frame >= scene.startFrame && key.frame < scene.endFrame &&
    [key.x, key.y, key.scale].every(Number.isFinite) && key.scale > 0)) return;
  if (keyframes[0].frame === keyframes[1].frame) return;
  return keyframes.map(({ frame, x, y, scale }) => ({ frame, x, y, scale }))
    .sort((left, right) => left.frame - right.frame);
}

export function framingAt(keyframes, frame) {
  if (!keyframes) return;
  const [first, last] = keyframes;
  if (frame <= first.frame) return first;
  if (frame >= last.frame) return last;
  const progress = (frame - first.frame) / (last.frame - first.frame);
  const interpolate = (field) => first[field] * (1 - progress) + last[field] * progress;
  return { x: interpolate('x'), y: interpolate('y'), scale: interpolate('scale') };
}
