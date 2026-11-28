export const layerFramePolicy = "frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

export function layerDocument(source) {
  return `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;color-scheme:light}</style>
<script>
let layerError = '';
window.addEventListener('error', (event) => { layerError = event.message || 'Layer resource failed'; });
window.addEventListener('unhandledrejection', () => { layerError = 'Layer promise rejected'; });
window.addEventListener('securitypolicyviolation', () => { layerError = 'Layer tried to load a blocked resource'; });
window.studioDrawFrame = async (frame, fps) => {
  try {
    await window.drawFrame?.(frame, fps);
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = frame * 1000 / fps;
    }
  } catch (error) {
    layerError = String(error.message || error);
  }
  return layerError;
};
let pendingFrame;
let drawing = false;
window.addEventListener('message', async (event) => {
  if (event.source !== parent || event.data?.type !== 'studio-frame') return;
  pendingFrame = event.data;
  if (drawing) return;
  drawing = true;
  while (pendingFrame) {
    const { frame, fps } = pendingFrame;
    pendingFrame = null;
    const error = await window.studioDrawFrame(frame, fps);
    parent.postMessage({ type: 'studio-layer', frame, error }, '*');
  }
  drawing = false;
});
</script>
${source}`;
}
