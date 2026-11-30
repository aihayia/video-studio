import React, { useEffect, useMemo, useRef, useState } from 'react';

import { layerDocument } from './scene-layer.mjs';
import { currentScenePreview } from './draft-export-state.mjs';

const emptySources = { backgroundColor: '', background: '', manim: '', web: '' };
const fields = [
  ['background', 'Background HTML (optional)'], ['manim', 'Manim Python'], ['web', 'Live web HTML'],
];

export function LiveLayer({ label, source, frame, fps }) {
  const iframe = useRef(null);
  const [error, setError] = useState('');
  const [readyFrame, setReadyFrame] = useState(null);
  const document = useMemo(() => layerDocument(source), [source]);
  const draw = () => iframe.current?.contentWindow?.postMessage({ type: 'studio-frame', frame, fps }, '*');

  useEffect(() => {
    const receive = (event) => {
      if (event.source === iframe.current?.contentWindow && event.data?.type === 'studio-layer') {
        setError(typeof event.data.error === 'string' ? event.data.error.slice(0, 500) : '');
        setReadyFrame(Number.isInteger(event.data.frame) ? event.data.frame : null);
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  useEffect(draw, [frame, fps, document]);

  return <>
    <iframe ref={iframe} title={label} sandbox="allow-scripts" srcDoc={document} onLoad={draw} data-ready-frame={readyFrame} />
    {error && <p className="scene-layer-error" role="alert">{label} layer: {error}</p>}
  </>;
}

function SceneStage({ preview, frame, captureId }) {
  const { sources, fps, manimUrl } = preview;
  const stage = useRef(null);
  const video = useRef(null);
  const [scale, setScale] = useState(1);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 360));
    resize.observe(stage.current);
    return () => resize.disconnect();
  }, []);

  function seekManim() {
    if (video.current?.readyState) video.current.currentTime = (frame + .5) / fps;
  }
  useEffect(seekManim, [frame, fps]);

  return <div className="scene-preview-stage" ref={stage} data-frame={frame} data-capture-id={captureId}>
    <div className="scene-preview-layers" style={{ transform: `scale(${scale})`,
      backgroundColor: sources.backgroundColor || 'transparent' }}>
      {sources.background.trim() && <LiveLayer label="Background" source={sources.background} frame={frame} fps={fps} />}
      {manimUrl && <video ref={video} src={manimUrl} muted playsInline preload="auto"
        aria-label="Manim layer" onLoadedMetadata={seekManim} onError={() => setMediaError(true)} />}
      {sources.web.trim() && <LiveLayer label="Live web" source={sources.web} frame={frame} fps={fps} />}
      {mediaError && <p className="scene-layer-error" role="alert">Manim layer could not load.</p>}
    </div>
  </div>;
}

export function DraftCapture() {
  const [view, setView] = useState(null);
  useEffect(() => {
    window.studioCaptureScene = (preview, id) => setView({ preview, id, frame: 0 });
    window.studioCaptureFrame = (frame) => setView((current) => ({ ...current, frame }));
    return () => {
      delete window.studioCaptureScene;
      delete window.studioCaptureFrame;
    };
  }, []);
  return view && <SceneStage key={view.id} preview={view.preview} frame={view.frame} captureId={view.id} />;
}

function ScenePreview({ preview, stale }) {
  const { fps, frames, narrationUrl, sourceRevision } = preview;
  const audio = useRef(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState('');
  const playFrom = useRef(0);

  useEffect(() => {
    if (!playing) return;
    let animation;
    const started = performance.now();
    const tick = (now) => {
      const next = playFrom.current + Math.floor((now - started) * fps / 1000);
      setFrame(Math.min(next, frames - 1));
      if (next >= frames) {
        audio.current?.pause();
        setPlaying(false);
      } else {
        animation = requestAnimationFrame(tick);
      }
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [playing, fps, frames]);

  function stop() {
    audio.current?.pause();
    setPlaying(false);
  }

  async function play() {
    playFrom.current = frame === frames - 1 ? 0 : frame;
    setFrame(playFrom.current);
    const time = playFrom.current / fps;
    if (audio.current && (!Number.isFinite(audio.current.duration) || time < audio.current.duration)) {
      try {
        audio.current.currentTime = time;
        await audio.current.play();
      } catch {
        setAudioError('Scene narration could not start.');
        return;
      }
    }
    setAudioError('');
    setPlaying(true);
  }

  return <section className="draft-scene-preview">
    <h3>Scene preview</h3>
    <p>{stale ? 'Earlier preview' : 'Rendered source'} · {sourceRevision.slice(0, 8)}</p>
    <SceneStage preview={preview} frame={frame} />
    {narrationUrl && <audio ref={audio} src={narrationUrl} preload="auto" />}
    {audioError && <p role="alert">{audioError}</p>}
    <div className="intake-actions">
      <button type="button" onClick={playing ? stop : play}>{playing ? 'Pause scene' : 'Play scene'}</button>
      <label>Preview frame<input type="range" min="0" max={frames - 1} value={frame}
        onChange={(event) => { stop(); setFrame(Number(event.target.value)); }} /></label>
      <output>{frame} / {frames - 1}</output>
    </div>
  </section>;
}

export function SceneVisuals({ scene, index, busy, aiPending, onGenerate, onSave, onRender }) {
  const { visuals, preview } = scene;
  const initial = visuals?.sources ?? emptySources;
  const [edit, setEdit] = useState(null);
  const sources = edit && edit.revision === visuals?.revision ? edit.sources : initial;
  const dirty = Object.keys(initial).some((name) => initial[name] !== sources[name]);
  const stale = !currentScenePreview(scene);
  const change = (event) => {
    const { name, value } = event.target;
    setEdit({ revision: visuals?.revision, sources: { ...sources, [name]: value } });
  };
  return <details className="intake-panel">
    <summary>Scene {index + 1} visuals</summary>
    <label>Background color (optional)<input name="backgroundColor" value={sources.backgroundColor}
      placeholder="#142028" maxLength={7} onChange={change} disabled={busy} /></label>
    {fields.map(([name, label]) => <label key={name}>{label}
      <textarea name={name} value={sources[name]} onChange={change} disabled={busy} rows={5} maxLength={16000} />
    </label>)}
    <div className="intake-actions">
      <button type="button" disabled={busy || dirty || aiPending} onClick={onGenerate}>
        {visuals ? 'Regenerate visual source' : 'Generate visual source'}
      </button>
      <button type="button" disabled={busy || (!dirty && Boolean(visuals))} onClick={() => onSave(sources)}>Save visual source</button>
      <button type="button" disabled={busy || !visuals || dirty} onClick={onRender}>Render scene preview</button>
    </div>
    {preview && <ScenePreview key={`${preview.sourceRevision}:${preview.frames}:${preview.narrationUrl}`}
      preview={preview} stale={stale || dirty} />}
  </details>;
}
