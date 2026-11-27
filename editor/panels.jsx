import React, { useEffect, useRef, useState } from 'react';
import { clock } from './playback.js';

export function Preview({ project, playback, caption, loading, framing }) {
  const { frame, ready, playing, error, videoProps, toggle, seek } = playback;
  const fps = project?.fps ?? 30;
  const style = framing && {
    transform: `translate(${framing.x / project.width * 100}%, ${framing.y / project.height * 100}%) scale(${framing.scale})`,
  };
  const timecode = `${clock(frame / fps)}:${String(frame % fps).padStart(2, '0')}`;
  let message = 'Loading pilot…';
  if (error) message = error;
  else if (!loading && !project) message = 'Pilot timeline could not be loaded';
  else if (project && !project.available) message = project.missingVideo ? 'Pilot export missing' : 'Pilot subtitle file missing';

  return <section className="monitor" aria-labelledby="preview-label">
    <div className="panel-heading">
      <h2 id="preview-label">Preview</h2>
      <output id="timecode">{timecode}</output>
    </div>
    <div id="stage" className="stage" tabIndex={0} aria-label="Preview monitor">
      <div id="preview-frame" className="preview-frame" hidden={!ready}>
        <video id="video" playsInline preload="metadata" aria-label="Database Index pilot" style={style} {...videoProps} />
        <div id="preview-caption" className="preview-caption" hidden={!caption}>{caption}</div>
      </div>
      <div id="media-status" role="status" hidden={ready}>{message}</div>
    </div>
    <div className="transport">
      <div className="transport-buttons">
        <button type="button" id="previous" aria-label="Previous frame" title="Previous frame (Left arrow)"
          disabled={!ready} onClick={() => seek(frame - 1)}>−1</button>
        <button type="button" id="play" className="primary" disabled={!ready} onClick={toggle}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" id="next" aria-label="Next frame" title="Next frame (Right arrow)"
          disabled={!ready} onClick={() => seek(frame + 1)}>+1</button>
      </div>
      <span className="metadata">Frame <output id="frame">{frame}</output></span>
    </div>
  </section>;
}

export function Timeline({ project, playback, currentScene, onScene, children }) {
  const { frame, ready, seek } = playback;
  return <section className="timeline" aria-labelledby="timeline-label">
    <div className="panel-heading">
      <h2 id="timeline-label">Timeline</h2>
      <span id="timeline-duration" className="metadata">{project && clock(project.duration)}</span>
    </div>
    <div className="timeline-controls">
      <input id="scrubber" type="range" min="0" max={project ? project.frameCount - 1 : 0}
        value={frame} aria-label="Timeline position" disabled={!ready}
        aria-valuetext={project && `${clock(frame / project.fps)}, frame ${frame}`}
        onChange={(event) => seek(event.target.valueAsNumber)} />
      <div id="scenes" className="scenes">
        {project?.scenes.map((scene, index) => <button type="button" key={scene.startFrame}
          disabled={!ready} aria-current={scene === currentScene || undefined}
          title={`${scene.name} · ${clock(scene.start)}–${clock(scene.end)}`}
          style={{ flexGrow: scene.end - scene.start }} onClick={() => onScene(index)}>{scene.name}</button>)}
      </div>
      {children}
    </div>
  </section>;
}

export function TrimForm({ scene, values, onChange, onSave, status, disabled, canSave }) {
  if (!scene) return null;
  return <form id="trim-form" className="subtitle-form" aria-label="Scene trim" onSubmit={onSave}>
    <span id="trim-scene-name">{scene.name}</span>
    <div className="subtitle-times">
      <label>First source frame<input id="trim-in" type="number" step="1" required
        min={scene.startFrame} max={scene.endFrame} value={values.first} disabled={disabled}
        onChange={(event) => onChange({ ...values, first: event.target.value })} /></label>
      <label>First excluded source frame<input id="trim-out" type="number" step="1" required
        min={scene.startFrame} max={scene.endFrame} value={values.last} disabled={disabled}
        onChange={(event) => onChange({ ...values, last: event.target.value })} /></label>
    </div>
    <div className="subtitle-actions">
      <button id="save-trim" type="submit" disabled={!canSave}>Save trim</button>
      <button id="reset-trim" type="button" disabled={disabled}
        onClick={() => onChange({ first: String(scene.startFrame), last: String(scene.endFrame) })}>
        Restore full scene
      </button>
    </div>
    <output id="trim-status" role="status">{status}</output>
  </form>;
}

export function FramingForm({ scene, values, onChange, onSave, status, disabled, canSave, reset, discard }) {
  if (!scene || scene.endFrame - scene.startFrame < 2) return null;
  return <form id="framing-form" className="subtitle-form" aria-label="Picture framing" onSubmit={onSave}>
    <h2>Picture framing</h2>
    {values?.map((key, index) => <fieldset key={index} disabled={disabled}>
      <legend>Keyframe {index + 1}</legend>
      <div className="framing-values">
        {Object.entries({ frame: 'Source frame', x: 'X offset (px)', y: 'Y offset (px)', scale: 'Scale' })
          .map(([field, label]) => <label key={field}>{label}<input type="number" required
            step={field === 'frame' ? '1' : 'any'} value={key[field]}
            min={field === 'frame' ? scene.startFrame : field === 'scale' ? 0 : undefined}
            max={field === 'frame' ? scene.endFrame - 1 : undefined}
            onChange={(event) => onChange(values.map((item, position) =>
              position === index ? { ...item, [field]: event.target.value } : item))} /></label>)}
      </div>
    </fieldset>)}
    <div className="subtitle-actions">
      {!values && <button type="button" disabled={disabled} onClick={() => onChange([
        { frame: scene.startFrame, x: 0, y: 0, scale: 1 },
        { frame: scene.endFrame - 1, x: 0, y: 0, scale: 1 },
      ])}>Add keyframes</button>}
      <button id="save-framing" type="submit" disabled={!canSave}>Save framing</button>
      {values && <button type="button" disabled={disabled} onClick={reset}>Reset framing</button>}
      {discard && <button type="button" disabled={disabled} onClick={discard}>Discard framing changes</button>}
    </div>
    <output id="framing-status" role="status">{status}</output>
  </form>;
}

export function HookForm({ hook, status, disabled, onChange, onSave }) {
  return <form id="hook-form" className="subtitle-form" aria-label="Native Hook source"
    onSubmit={(event) => { event.preventDefault(); onSave(hook.source); }}>
    <h2>Native Hook</h2>
    {hook && <>
      <label>Manim source<textarea value={hook.source} onChange={(event) => onChange(event.target.value)}
        disabled={disabled} rows={12} spellCheck={false} required /></label>
      <div className="subtitle-actions">
        <button type="submit" disabled={disabled || !hook.source.trim()}>Render and save Hook</button>
        {hook.replacement && <button type="button" disabled={disabled} onClick={() => onSave(null)}>
          Restore original Hook
        </button>}
      </div>
    </>}
    <output id="hook-status" role="status">{status}</output>
  </form>;
}

export function HookAudioForm({ replacement, status, disabled, onSave }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  return <form className="subtitle-form" aria-label="Hook narration" onSubmit={async (event) => {
    event.preventDefault();
    if (file && await onSave(file) && input.current) {
      input.current.value = '';
      setFile(null);
    }
  }}>
    <h2>Hook narration</h2>
    <label>WAV recording (up to 5 seconds)
      <input ref={input} type="file" accept=".wav,audio/wav" disabled={disabled}
        onChange={(event) => setFile(event.target.files[0] ?? null)} />
    </label>
    <div className="subtitle-actions">
      <button type="submit" disabled={disabled || !file}>Save narration</button>
      {replacement && <button type="button" disabled={disabled} onClick={() => onSave(null)}>
        Restore original narration
      </button>}
    </div>
    <output role="status">{status}</output>
  </form>;
}

export function Captions({ subtitles, scene, currentCue, selected, onSelect, ready, children }) {
  const list = useRef(null);
  const active = useRef(null);
  const text = subtitles[currentCue]?.text;
  useEffect(() => {
    if (!active.current) return;
    const row = active.current.getBoundingClientRect();
    const bounds = list.current.getBoundingClientRect();
    if (row.top < bounds.top || row.bottom > bounds.bottom) list.current.scrollTop += row.top - bounds.top - 6;
  }, [currentCue]);
  return <aside className="inspector" aria-labelledby="caption-label">
    <div className="panel-heading">
      <h2 id="caption-label">Captions</h2>
      <span id="caption-count" className="metadata">{subtitles.length ? `${subtitles.length} cues` : ''}</span>
    </div>
    <div className="caption-current">
      <span id="scene-name" className="scene-name">{scene?.name ?? '—'}</span>
      <p id="active-caption">{text || 'No caption at this frame'}</p>
    </div>
    {children}
    <ol id="captions" className="captions" aria-label="Caption timeline" ref={list}>
      {subtitles.map((cue, index) => <li key={cue.id}>
        <button type="button" disabled={!ready} onClick={() => onSelect(index)}
          ref={index === currentCue ? active : undefined}
          aria-current={index === currentCue || undefined} aria-pressed={index === selected || undefined}>
          <time>{clock(cue.startMs / 1000)}</time><span>{cue.text}</span>
        </button>
      </li>)}
    </ol>
  </aside>;
}

export function SubtitleForm({ values, onChange, onSave, status, conflict, onReload, sourceTimes, saving, canSave }) {
  return <form id="subtitle-form" className="subtitle-form" hidden={!values} onSubmit={onSave}>
    {values && <>
      <label htmlFor="subtitle-text">Subtitle text</label>
      <textarea id="subtitle-text" rows="2" maxLength={1000} required disabled={saving}
        value={values.text} onChange={(event) => onChange({ ...values, text: event.target.value })} />
      <span id="subtitle-source-note" className="metadata" hidden={!sourceTimes}>
        Subtitle times refer to the original video.
      </span>
      <div className="subtitle-times">
        <label>Start (s)<input id="subtitle-start" type="number" min="0" step="0.001" required disabled={saving}
          value={values.start} onChange={(event) => onChange({ ...values, start: event.target.value })} /></label>
        <label>End (s)<input id="subtitle-end" type="number" min="0" step="0.001" required disabled={saving}
          value={values.end} onChange={(event) => onChange({ ...values, end: event.target.value })} /></label>
      </div>
      <div className="subtitle-actions">
        <button id="save-subtitles" type="submit" disabled={!canSave}>Save subtitles</button>
        <button id="reload-subtitles" type="button" hidden={!conflict} disabled={saving}
          onClick={onReload}>Reload saved subtitles</button>
      </div>
      <output id="subtitle-status" role="status">{status}</output>
    </>}
  </form>;
}

export function ExportResult({ status, downloads }) {
  return <div id="export-result" className="export-result" hidden={!status}>
    <output id="export-status" role="status">{status}</output>
    <div id="export-links" hidden={!downloads}>
      <a id="export-mp4" href={downloads?.video} download>Download MP4</a>
      <a id="export-vtt" href={downloads?.captions} download>Download WebVTT</a>
    </div>
  </div>;
}
