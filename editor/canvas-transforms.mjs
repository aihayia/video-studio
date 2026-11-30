export const resizeDirections = {
  'north-west': [-1, -1], north: [0, -1], 'north-east': [1, -1],
  west: [-1, 0], east: [1, 0], 'south-west': [-1, 1], south: [0, 1], 'south-east': [1, 1],
};
const rounded = (value) => Math.round(value * 100) / 100 || 0;
export const normalizeRotation = (value) => rounded(((value + 180) % 360 + 360) % 360 - 180);
const validTransform = (visual) => ['x', 'y', 'width', 'height', 'rotation', 'scale'].every((key) => Number.isFinite(visual[key])) &&
  visual.width > 0 && visual.height > 0 && visual.scale > 0;

function halfExtents(visual) {
  const angle = visual.rotation * Math.PI / 180;
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
  return { x: visual.scale * (c * visual.width + s * visual.height) / 2,
    y: visual.scale * (s * visual.width + c * visual.height) / 2 };
}

function anchors(visual) {
  const half = halfExtents(visual);
  const x = visual.x + visual.width / 2, y = visual.y + visual.height / 2;
  return { x: [x - half.x, x, x + half.x], y: [y - half.y, y, y + half.y] };
}

export function snapVisualPosition(visual, position, targets, project, pixelsPerUnit) {
  const unchanged = { patch: position, guides: [] };
  if (!validTransform(visual) || ![position.x, position.y, project.width, project.height, pixelsPerUnit.x, pixelsPerUnit.y].every(Number.isFinite) ||
      project.width <= 0 || project.height <= 0 || pixelsPerUnit.x <= 0 || pixelsPerUnit.y <= 0) return unchanged;
  const moving = anchors({ ...visual, ...position });
  const axes = { x: [0, project.width / 2, project.width], y: [0, project.height / 2, project.height] };
  for (const target of targets) {
    if (target === visual || (visual.id !== undefined && target.id === visual.id) || !validTransform(target)) continue;
    const points = anchors(target);
    axes.x.push(...points.x); axes.y.push(...points.y);
  }
  const patch = { ...position }, guides = [];
  for (const axis of ['x', 'y']) {
    let best = null;
    for (const target of axes[axis]) for (const anchor of moving[axis]) {
      const distance = Math.abs(target - anchor) * pixelsPerUnit[axis];
      if (distance < 8 && (!best || distance < best.distance)) best = { distance, delta: target - anchor, position: target };
    }
    if (best) { patch[axis] = rounded(position[axis] + best.delta); guides.push({ axis, position: best.position }); }
  }
  return { patch, guides };
}

export function resizeVisual(visual, handle, delta, preserveAspect = false) {
  const direction = resizeDirections[handle];
  if (!direction || !validTransform(visual) || !Number.isFinite(delta.x) || !Number.isFinite(delta.y)) return null;
  if (delta.x === 0 && delta.y === 0) return { x: visual.x, y: visual.y, width: visual.width, height: visual.height };
  const [hx, hy] = direction;
  const angle = visual.rotation * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const dx = (c * delta.x + s * delta.y) / visual.scale;
  const dy = (-s * delta.x + c * delta.y) / visual.scale;
  let width = hx ? Math.max(1, visual.width + hx * dx) : visual.width;
  let height = hy ? Math.max(1, visual.height + hy * dy) : visual.height;
  if (preserveAspect && hx && hy) {
    const factor = Math.max(1 / Math.min(visual.width, visual.height),
      Math.abs(hx * dx / visual.width) >= Math.abs(hy * dy / visual.height)
        ? (visual.width + hx * dx) / visual.width : (visual.height + hy * dy) / visual.height);
    width = visual.width * factor; height = visual.height * factor;
  }
  width = Math.max(1, rounded(width)); height = Math.max(1, rounded(height));
  const localX = hx * (width - visual.width) / 2, localY = hy * (height - visual.height) / 2;
  const centerX = visual.x + visual.width / 2 + visual.scale * (c * localX - s * localY);
  const centerY = visual.y + visual.height / 2 + visual.scale * (s * localX + c * localY);
  return { x: rounded(centerX - width / 2), y: rounded(centerY - height / 2), width, height };
}

export function rotateVisual(visual, start, point, snap = false) {
  if (!validTransform(visual) || ![start.x, start.y, point.x, point.y].every(Number.isFinite)) return null;
  if (start.x === point.x && start.y === point.y) return { rotation: visual.rotation };
  const center = { x: visual.x + visual.width / 2, y: visual.y + visual.height / 2 };
  if (Math.hypot(point.x - center.x, point.y - center.y) < .0001) return { rotation: visual.rotation };
  const delta = (Math.atan2(point.y - center.y, point.x - center.x) - Math.atan2(start.y - center.y, start.x - center.x)) * 180 / Math.PI;
  const rotation = visual.rotation + delta;
  return { rotation: normalizeRotation(snap ? Math.round(rotation / 15) * 15 : rotation) };
}

export function alignVisual(visual, alignment, project) {
  if (!validTransform(visual) || !Number.isFinite(project.width) || !Number.isFinite(project.height) || project.width <= 0 || project.height <= 0) return null;
  const { x: halfWidth, y: halfHeight } = halfExtents(visual);
  switch (alignment) {
    case 'left': return { x: rounded(halfWidth - visual.width / 2) };
    case 'center': return { x: rounded((project.width - visual.width) / 2) };
    case 'right': return { x: rounded(project.width - halfWidth - visual.width / 2) };
    case 'top': return { y: rounded(halfHeight - visual.height / 2) };
    case 'middle': return { y: rounded((project.height - visual.height) / 2) };
    case 'bottom': return { y: rounded(project.height - halfHeight - visual.height / 2) };
    default: return null;
  }
}
