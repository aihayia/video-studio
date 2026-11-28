import React, { useRef, useState } from 'react';
import { LiveLayer } from './scene-visuals.jsx';
import { visualTemplates } from './visual-gallery.mjs';

export function VisualLayer({ source, frame = 0, fps = 15, title }) {
  return <LiveLayer label={title} source={source} frame={frame} fps={fps} />;
}

export function VisualLibrary({ visuals, selected, onSelect, onAdd, onUpdate, references, onReferences }) {
  const [tab, setTab] = useState('Gallery');
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState('All');
  return <>
    <div className="visual-library-tabs">{['Gallery', 'Layers'].map((name) =>
      <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</div>
    {tab === 'Gallery' ? <>
      <label>Search visuals<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label>Format<select value={format} onChange={(event) => setFormat(event.target.value)}>
        {['All', 'SVG', 'HTML'].map((name) => <option key={name}>{name}</option>)}</select></label>
      <div className="visual-gallery">{visualTemplates.filter((template) =>
        (format === 'All' || template.format === format) &&
        (template.name + ' ' + template.category).toLowerCase().includes(query.toLowerCase())).map((template) =>
        <article key={template.id} draggable onDragStart={(event) =>
          event.dataTransfer.setData('application/x-studio-template', template.id)}>
          <div className="visual-gallery-preview"><VisualLayer source={template.source} title={template.name + ' preview'} /></div>
          <strong>{template.name}</strong><span className="metadata">{template.format} · {template.category}</span>
          <button onClick={() => onAdd(template)} aria-label={'Add ' + template.name}>Add to scene</button>
          <button aria-label={'Reference ' + template.name} aria-pressed={references.includes(template.id)}
            onClick={() => onReferences(references.includes(template.id)
              ? references.filter((id) => id !== template.id) : [...references, template.id])}>AI reference</button>
        </article>)}</div>
      <p className="metadata">AI references: {references.length}. Saved for future scene generation.</p>
    </> : <>
      <h2>Layers</h2>
      {!visuals.length && <p>No visuals added to this scene.</p>}
      {visuals.toReversed().sort((a, b) => b.zIndex - a.zIndex).map((visual) => <div key={visual.id} className="visual-layer-row">
        <button aria-label={'Select layer ' + visual.name} aria-pressed={selected === visual.id}
          onClick={() => onSelect(visual.id)}>{visual.name}</button>
        <button aria-label={'Visible ' + visual.name} aria-pressed={visual.visible}
          onClick={() => onUpdate(visual.id, { visible: !visual.visible })}>{visual.visible ? 'Hide' : 'Show'}</button>
        <button aria-label={'Locked ' + visual.name} aria-pressed={visual.locked}
          onClick={() => onUpdate(visual.id, { locked: !visual.locked })}>{visual.locked ? 'Unlock' : 'Lock'}</button>
      </div>)}
    </>}
  </>;
}

export function VisualCanvas({ project, visuals, frame, selected, onSelect, onUpdate, onAdd, title }) {
  const canvas = useRef(null);
  const drag = useRef(null);
  function point(event) {
    const rect = canvas.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * project.width / rect.width,
      y: (event.clientY - rect.top) * project.height / rect.height };
  }
  return <div ref={canvas} className="scene-editor-canvas" style={{ aspectRatio: `${project.width} / ${project.height}` }}
    aria-label={visuals.length ? 'Canvas for ' + title : 'Empty canvas for ' + title}
    onClick={(event) => { if (event.target === event.currentTarget) onSelect(null); }}
    onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
      event.preventDefault();
      const template = visualTemplates.find(({ id }) => id === event.dataTransfer.getData('application/x-studio-template'));
      if (template) { const p = point(event); onAdd(template, { x: p.x - template.width / 2, y: p.y - template.height / 2 }); }
    }}>
    {visuals.filter((visual) => visual.visible && frame >= visual.startFrame && frame < visual.startFrame + visual.durationFrames)
      .map((visual) => <div key={visual.id} role="button" tabIndex={0} aria-label={'Select visual ' + visual.name}
        aria-pressed={selected === visual.id} className="canvas-visual" style={{
          left: visual.x / project.width * 100 + '%', top: visual.y / project.height * 100 + '%',
          width: visual.width / project.width * 100 + '%', height: visual.height / project.height * 100 + '%',
          transform: `rotate(${visual.rotation}deg) scale(${visual.scale})`, opacity: visual.opacity, zIndex: visual.zIndex,
        }} onClick={() => onSelect(visual.id)} onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(visual.id); }
        }} onPointerDown={(event) => {
          onSelect(visual.id);
          if (visual.locked) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { ...point(event), id: visual.id, originX: visual.x, originY: visual.y };
        }} onPointerMove={(event) => {
          const start = drag.current;
          if (!start || start.id !== visual.id) return;
          const p = point(event);
          onUpdate(visual.id, { x: Math.round(start.originX + p.x - start.x), y: Math.round(start.originY + p.y - start.y) });
        }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <VisualLayer source={visual.source} frame={frame - visual.startFrame} fps={project.fps} title={visual.name + ' layer'} />
      </div>)}
  </div>;
}

export function VisualInspector({ visual, onUpdate, onRemove }) {
  return <section aria-label="Visual inspector">
    <h2>Visual inspector</h2>
    <label>Visual name<input disabled={visual.locked} value={visual.name} onChange={(event) => onUpdate({ name: event.target.value })} /></label>
    <p>{visual.engine} · {visual.mode} · {visual.templateRef?.id || 'Custom visual'}</p>
    <div className="visual-transform-fields">{[
      ['x', 'Position X'], ['y', 'Position Y'], ['width', 'Width'], ['height', 'Height'],
      ['scale', 'Scale'], ['rotation', 'Rotation'], ['opacity', 'Opacity'], ['zIndex', 'Stack order'],
      ['startFrame', 'Start frame'], ['durationFrames', 'Duration frames'],
    ].map(([key, label]) => <label key={key}>{label}<input type="number" step={['scale', 'opacity'].includes(key) ? '0.1' : '1'}
      disabled={visual.locked} value={visual[key]} onChange={(event) => onUpdate({ [key]: Number(event.target.value) })} /></label>)}</div>
    <details><summary>Visual source</summary><label>HTML / SVG / JavaScript<textarea rows={10}
      disabled={visual.locked} value={visual.source} onChange={(event) => onUpdate({ source: event.target.value })} /></label></details>
    <button disabled={visual.locked} onClick={onRemove}>Remove visual</button>
  </section>;
}
