import React, { useRef, useState } from 'react';
import { LiveLayer } from './scene-visuals.jsx';
import { visualTemplates } from './visual-gallery.mjs';
import { isVisualLocked, visibleVisualTrackIds, sortVisualsByStack } from './visual-instances.mjs';
import { resizeDirections, resizeVisual, rotateVisual, normalizeRotation, snapVisualPosition } from './canvas-transforms.mjs';

export function VisualLayer({ source, frame = 0, fps = 15, title }) {
  return <LiveLayer label={title} source={source} frame={frame} fps={fps} />;
}

export function VisualLibrary({ view: tab = 'Gallery', visuals, tracks, selected, onSelect, onAdd, onPreview, onUpdate, references, onReferences }) {
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState('All');
  const [category, setCategory] = useState('All categories');
  return <>
    {tab === 'Gallery' ? <>
      <label>Search visuals<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label>Format<select value={format} onChange={(event) => setFormat(event.target.value)}>
        {['All', 'SVG', 'HTML'].map((name) => <option key={name}>{name}</option>)}<option disabled>Manim · planned</option></select></label>
      <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}>
        {['All categories', ...new Set(visualTemplates.map((template) => template.category))].map((name) => <option key={name}>{name}</option>)}</select></label>
      <div className="visual-gallery">{visualTemplates.filter((template) =>
        (format === 'All' || template.format === format) &&
        (category === 'All categories' || template.category === category) &&
        (template.name + ' ' + template.category).toLowerCase().includes(query.toLowerCase())).map((template) =>
        <article key={template.id} draggable onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy';
          event.dataTransfer.setData('application/x-studio-template', template.id);
        }}>
          <div className="visual-gallery-preview"><VisualLayer source={template.source} title={template.name + ' preview'} /></div>
          <strong>{template.name}</strong><span className="metadata">{template.format} · v{template.version} · {template.defaultDurationFrames / 15}s</span>
          <button onClick={() => onPreview(template)} aria-label={'Preview ' + template.name}>Preview</button>
          <button onClick={() => onAdd(template)} aria-label={'Add ' + template.name}>Add to scene</button>
          <button aria-label={'Reference ' + template.name} aria-pressed={references.includes(template.id)}
            onClick={() => onReferences(references.includes(template.id)
              ? references.filter((id) => id !== template.id) : [...references, template.id])}>AI reference</button>
        </article>)}</div>
      <p className="metadata">AI references: {references.length}. Saved for future scene generation.</p>
    </> : <>
      <h2>Project Visuals</h2>
      {!visuals.length && <p>No visuals added to this project.</p>}
      {sortVisualsByStack(visuals, tracks).toReversed().map((visual) => <div key={visual.id} className="visual-layer-row">
        <button aria-label={'Select layer ' + visual.name} aria-pressed={selected === visual.id}
          onClick={() => onSelect(visual.id)}>{visual.name}</button>
        <button aria-label={'Visible ' + visual.name} aria-pressed={visual.visible}
          disabled={Boolean(tracks.find((track) => track.id === visual.trackId)?.locked)}
          onClick={() => onUpdate(visual.id, { visible: !visual.visible })}>{visual.visible ? 'Hide' : 'Show'}</button>
        <button aria-label={'Locked ' + visual.name} aria-pressed={visual.locked}
          disabled={Boolean(tracks.find((track) => track.id === visual.trackId)?.locked)}
          onClick={() => onUpdate(visual.id, { locked: !visual.locked })}>{visual.locked ? 'Unlock' : 'Lock'}</button>
      </div>)}
    </>}
  </>;
}

export function VisualCanvas({ project, visuals, tracks, frame, selected, onSelect, onUpdate, onAdd, title, showGrid, safeArea, snapping, showGuides,
  onBeginEdit, onEndEdit, onCancelEdit }) {
  const canvas = useRef(null);
  const drag = useRef(null);
  const [snapGuides, setSnapGuides] = useState([]);
  const visibleTracks = visibleVisualTrackIds(tracks);
  function point(event) {
    const rect = canvas.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * project.width / rect.width,
      y: (event.clientY - rect.top) * project.height / rect.height };
  }
  const paintOrder = sortVisualsByStack(visuals, tracks);
  const layerIndex = new Map(paintOrder.map(({ id }, index) => [id, index]));
  const activeVisuals = visuals.filter((visual) => visual.visible && visibleTracks.has(visual.trackId) && frame >= visual.startFrame && frame < visual.startFrame + visual.durationFrames);
  const selectedVisual = activeVisuals.find(({ id }) => id === selected);
  const style = (visual, zIndex) => ({ left: visual.x / project.width * 100 + '%', top: visual.y / project.height * 100 + '%',
    width: visual.width / project.width * 100 + '%', height: visual.height / project.height * 100 + '%',
    transform: `rotate(${visual.rotation}deg) scale(${visual.scale})`, zIndex });
  function begin(event, visual) {
    if (event.button !== 0) return;
    onSelect(visual.id);
    if (isVisualLocked(visual, tracks)) return;
    event.preventDefault(); event.stopPropagation();
    const handle = event.target.closest('[data-transform-handle]');
    (handle || event.currentTarget).focus();
    onBeginEdit();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSnapGuides([]);
    drag.current = { point: point(event), visual: { ...visual }, mode: handle?.dataset.transformHandle || 'move', pointerId: event.pointerId,
      snapping, moved: false, targets: activeVisuals.filter((target) => target.id !== visual.id && target.opacity > 0) };
  }
  function move(event) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const p = point(event), delta = { x: p.x - start.point.x, y: p.y - start.point.y };
    let patch = start.mode === 'move' ? { x: Math.round(start.visual.x + delta.x), y: Math.round(start.visual.y + delta.y) }
      : start.mode === 'rotate' ? rotateVisual(start.visual, start.point, p, event.shiftKey)
        : resizeVisual(start.visual, start.mode, delta, event.shiftKey);
    const rect = canvas.current.getBoundingClientRect();
    const pixelsPerUnit = { x: rect.width / project.width, y: rect.height / project.height };
    start.moved ||= Math.abs(delta.x * pixelsPerUnit.x) >= 2 || Math.abs(delta.y * pixelsPerUnit.y) >= 2;
    if (start.mode === 'move' && start.snapping && start.moved && !event.altKey) {
      const result = snapVisualPosition(start.visual, { x: start.visual.x + delta.x, y: start.visual.y + delta.y }, start.targets, project, pixelsPerUnit);
      for (const guide of result.guides) patch[guide.axis] = result.patch[guide.axis];
      setSnapGuides(result.guides);
    } else setSnapGuides([]);
    if (patch) onUpdate(start.visual.id, patch);
  }
  function finish(event) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    move(event); drag.current = null; setSnapGuides([]); onEndEdit();
    event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function cancel() { if (drag.current) { drag.current = null; setSnapGuides([]); onCancelEdit(); } }
  function key(event, visual, handle) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); return; }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    if (isVisualLocked(visual, tracks)) return;
    if (handle === 'rotate') {
      const sign = ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1;
      onUpdate(visual.id, { rotation: normalizeRotation(visual.rotation + sign * (event.shiftKey ? 15 : 1)) });
    } else {
      const [hx, hy] = resizeDirections[handle];
      const amount = event.shiftKey ? 10 : 1;
      const x = hx ? ({ ArrowLeft: -amount, ArrowRight: amount }[event.key] || 0) : 0;
      const y = hy ? ({ ArrowUp: -amount, ArrowDown: amount }[event.key] || 0) : 0;
      const angle = visual.rotation * Math.PI / 180;
      const patch = resizeVisual(visual, handle, { x: visual.scale * (Math.cos(angle) * x - Math.sin(angle) * y),
        y: visual.scale * (Math.sin(angle) * x + Math.cos(angle) * y) }, event.shiftKey);
      if (patch) onUpdate(visual.id, patch);
    }
  }
  return <div ref={canvas} className="scene-editor-canvas" data-grid={showGrid} data-safe-area={safeArea} style={{ aspectRatio: `${project.width} / ${project.height}` }}
    aria-label={visuals.length ? 'Canvas for ' + title : 'Empty canvas for ' + title}
    onClick={(event) => { if (event.target === event.currentTarget) onSelect(null); }}
    onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
      event.preventDefault();
      const template = visualTemplates.find(({ id }) => id === event.dataTransfer.getData('application/x-studio-template'));
      if (template) { const p = point(event); onAdd(template, { x: p.x - template.width / 2, y: p.y - template.height / 2 }); }
    }}>
    {activeVisuals.map((visual) => <div key={visual.id} role="button" tabIndex={0} aria-label={'Select visual ' + visual.name}
        aria-pressed={selected === visual.id} className="canvas-visual" style={style(visual, layerIndex.get(visual.id))}
        onClick={() => onSelect(visual.id)} onKeyDown={(event) => {
          if (event.key === 'Escape' && drag.current) { event.preventDefault(); cancel(); return; }
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(visual.id); }
        }} onPointerDown={(event) => begin(event, visual)} onPointerMove={move} onPointerUp={finish}
        onPointerCancel={cancel} onLostPointerCapture={cancel}>
        <div className="canvas-visual-content" style={{ opacity: visual.opacity }}>
          <VisualLayer source={visual.source} frame={visual.sourceInFrame + frame - visual.startFrame} fps={project.fps} title={visual.name + ' layer'} />
        </div>
      </div>)}
    {selectedVisual && <div className="canvas-transform-overlay" role="group" aria-label={'Transform ' + selectedVisual.name}
      data-locked={isVisualLocked(selectedVisual, tracks)} style={style(selectedVisual, 2147483646)}
      onPointerDown={(event) => begin(event, selectedVisual)} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={cancel} onLostPointerCapture={cancel} onClick={(event) => event.stopPropagation()}>
      {!isVisualLocked(selectedVisual, tracks) && <>
        {Object.entries(resizeDirections).map(([name, [x, y]]) => <span key={name} role="button" tabIndex={0}
          className={'canvas-resize-handle ' + name} data-transform-handle={name} aria-label={'Resize ' + name + ' ' + selectedVisual.name}
          title="Drag to resize · Shift on corners preserves aspect ratio · Arrow keys adjust size"
          style={{ left: (x + 1) * 50 + '%', top: (y + 1) * 50 + '%' }} onKeyDown={(event) => key(event, selectedVisual, name)} />)}
        <span className="canvas-rotation-stem" />
        <span role="slider" tabIndex={0} className="canvas-rotation-handle" data-transform-handle="rotate"
          aria-label={'Rotate ' + selectedVisual.name} aria-valuemin={-180} aria-valuemax={180}
          aria-valuenow={normalizeRotation(selectedVisual.rotation)} title="Drag to rotate · Shift snaps to 15° · Arrow keys adjust rotation"
          onKeyDown={(event) => key(event, selectedVisual, 'rotate')} />
      </>}
    </div>}
    {showGuides && snapGuides.map((guide) => <div key={guide.axis} aria-label={'Canvas snap guide ' + guide.axis}
      className={'canvas-snap-guide axis-' + guide.axis} style={guide.axis === 'x'
        ? { left: guide.position / project.width * 100 + '%' } : { top: guide.position / project.height * 100 + '%' }} />)}
  </div>;
}

export function VisualInspector({ visual, tracks, tab = 'Transform', onUpdate, onRemove }) {
  const codeDialog = useRef(null);
  const trackLocked = Boolean(tracks.find((track) => track.id === visual.trackId)?.locked);
  const locked = isVisualLocked(visual, tracks);
  return <section aria-label="Visual inspector">
    <h2>Visual inspector</h2>
    <label>Visual name<input disabled={locked} value={visual.name} onChange={(event) => onUpdate({ name: event.target.value })} /></label>
    <p>{visual.engine} · {visual.mode} · {visual.templateRef?.id || 'Custom visual'}</p>
    {trackLocked && <p className="metadata">Track is locked. Unlock it in the timeline to edit this visual.</p>}
    <label>Visual track<select aria-label="Visual track" value={visual.trackId} disabled={locked}
      onChange={(event) => onUpdate({ trackId: event.target.value })}>
      {tracks.map((track) => <option key={track.id} value={track.id} disabled={Boolean(track.locked)}>{track.name}</option>)}</select></label>
    {['Transform', 'Timing'].includes(tab) && <div className="visual-transform-fields">{(tab === 'Timing' ? [
      ['startFrame', 'Start frame'], ['durationFrames', 'Duration frames'], ['sourceInFrame', 'Source in frame'],
    ] : [
      ['x', 'Position X'], ['y', 'Position Y'], ['width', 'Width'], ['height', 'Height'],
      ['scale', 'Scale'], ['rotation', 'Rotation'], ['opacity', 'Opacity'], ['zIndex', 'Stack order'],
    ]).map(([key, label]) => <label key={key}>{label}<input type="number" step={['scale', 'opacity'].includes(key) ? '0.1' : '1'}
      disabled={locked} value={visual[key]} onChange={(event) => onUpdate({ [key]: Number(event.target.value) })} /></label>)}</div>}
    {tab === 'Timing' && <p className="metadata">Absolute project frames · End frame {visual.startFrame + visual.durationFrames} (exclusive). Visuals can span scenes.</p>}
    {tab === 'Source Code' && <><button onClick={() => codeDialog.current.showModal()}>Expand source editor</button>
      <label>HTML / SVG / JavaScript<textarea aria-label="HTML / SVG / JavaScript" rows={16} spellCheck={false}
        disabled={locked} value={visual.source} onChange={(event) => onUpdate({ source: event.target.value })} /></label>
      <dialog ref={codeDialog} className="source-code-dialog"><div className="panel-heading"><strong>{visual.name} / Source Code</strong>
        <button onClick={() => codeDialog.current.close()}>Close source editor</button></div>
        <label>Expanded visual source<textarea aria-label="Expanded visual source" rows={24} spellCheck={false} disabled={locked}
          value={visual.source} onChange={(event) => onUpdate({ source: event.target.value })} /></label>
      </dialog></>}
    {tab === 'Transform' && <><div className="intake-actions">
      <button disabled={trackLocked} aria-pressed={visual.visible} onClick={() => onUpdate({ visible: !visual.visible })}>{visual.visible ? 'Hide' : 'Show'}</button>
      <button disabled={trackLocked} aria-pressed={visual.locked} onClick={() => onUpdate({ locked: !visual.locked })}>{visual.locked ? 'Unlock' : 'Lock'}</button>
    </div><button disabled={locked} onClick={onRemove}>Remove visual</button></>}
  </section>;
}
