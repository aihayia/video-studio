const svg = (content) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" style="width:100%;height:100%;display:block" fill="none" stroke="#70debd" stroke-width="3">${content}</svg>`;
const node = (x, y, label) => `<circle cx="${x}" cy="${y}" r="17" fill="#203b3d"/><text x="${x}" y="${y + 5}" fill="#ecf3f1" stroke="none" font-size="13" font-family="sans-serif" text-anchor="middle">${label}</text>`;
const box = (x, y, label) => `<rect x="${x}" y="${y}" width="40" height="45" rx="4" fill="#203b3d"/><text x="${x + 20}" y="${y + 29}" fill="#ecf3f1" stroke="none" font-size="16" font-family="sans-serif" text-anchor="middle">${label}</text>`;

export const visualTemplates = [
  { id: 'binary-tree', name: 'Binary Tree', category: 'Data structures', format: 'SVG',
    source: svg('<path d="M120 32L58 95M120 32L182 95"/>' + node(120, 32, '50') + node(58, 95, '25') + node(182, 95, '75')) },
  { id: 'data-flow', name: 'Data Flow', category: 'Architecture', format: 'SVG',
    source: svg('<rect x="20" y="55" width="55" height="50" rx="6" fill="#203b3d"/><path d="M75 80H165m-12-10l12 10-12 10"/><rect x="165" y="55" width="55" height="50" rx="6" fill="#203b3d"/>') },
  { id: 'server', name: 'Server', category: 'Architecture', format: 'SVG',
    source: svg([30, 67, 104].map((y) => `<rect x="42" y="${y}" width="156" height="28" rx="4" fill="#203b3d"/><circle cx="180" cy="${y + 14}" r="3" fill="#70debd"/>`).join('')) },
  { id: 'database', name: 'Database', category: 'Architecture', format: 'SVG',
    source: svg('<path d="M65 40v80c0 25 110 25 110 0V40" fill="#203b3d"/><ellipse cx="120" cy="40" rx="55" ry="18" fill="#203b3d"/><path d="M65 75c0 25 110 25 110 0M65 105c0 25 110 25 110 0"/>') },
  { id: 'array', name: 'Array', category: 'Data structures', format: 'SVG',
    source: svg([1, 2, 3, 4, 5].map((label, index) => box(5 + index * 47, 55, label)).join('')) },
  { id: 'code-block', name: 'Code Block', category: 'Programming', format: 'HTML',
    source: '<pre style="box-sizing:border-box;margin:0;padding:18px;border:1px solid #45636a;border-radius:8px;color:#ecf3f1;background:#1b303e;font:16px/1.8 monospace;white-space:pre-wrap">SELECT *\nFROM users\nWHERE id = 60;</pre>' },
  { id: 'counter', name: 'Counter', category: 'Numbers', format: 'HTML',
    source: '<output style="display:block;color:#70debd;font:600 64px sans-serif;text-align:center">0</output><script>window.drawFrame=(frame)=>{document.querySelector("output").textContent=frame};</script>' },
].map((template) => ({ ...template, version: 1, engine: 'web', mode: 'live',
  width: 240, height: 160, defaultDurationFrames: 120, license: 'Project-authored' }));

export function instantiateVisual(template, scene, localFrame, position) {
  const startFrame = Math.max(0, Math.min(scene.durationFrames - 1, localFrame));
  return {
    id: crypto.randomUUID(), sceneId: scene.id, templateRef: { id: template.id, version: template.version },
    name: template.name, engine: template.engine, mode: template.mode, source: template.source,
    x: position.x, y: position.y, width: template.width, height: template.height,
    startFrame, durationFrames: Math.min(template.defaultDurationFrames, scene.durationFrames - startFrame),
    scale: 1, rotation: 0, opacity: 1, zIndex: 0, visible: true, locked: false,
  };
}
