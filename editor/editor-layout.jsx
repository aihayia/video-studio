import React, { useEffect, useRef, useState } from 'react';
import { frameTimecode } from './scene-timeline.jsx';
import { VisualLibrary, VisualLayer } from './visual-workspace.jsx';

export function PlannedButton({ children, ...props }) {
  return <button type="button" disabled title="Planned — backend integration follows the layout" {...props}>{children}</button>;
}

export function PanelDivider({ label, orientation = 'vertical', value, min, max, onChange, reverse = false }) {
  const drag = useRef(null);
  return <div className={'panel-divider ' + orientation} role="separator" tabIndex={0}
    aria-label={label} aria-orientation={orientation} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value)}
    onKeyDown={(event) => {
      const delta = { ArrowLeft: -16, ArrowRight: 16, ArrowUp: -16, ArrowDown: 16 }[event.key];
      if (delta) { event.preventDefault(); onChange(Math.max(min, Math.min(max, value + delta * (reverse ? -1 : 1)))); }
    }} onPointerDown={(event) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { coordinate: orientation === 'vertical' ? event.clientX : event.clientY, value };
    }} onPointerMove={(event) => {
      if (!drag.current) return;
      const coordinate = orientation === 'vertical' ? event.clientX : event.clientY;
      onChange(Math.max(min, Math.min(max, drag.current.value + (coordinate - drag.current.coordinate) * (reverse ? -1 : 1))));
    }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />;
}

export function EditorTopbar({ project, sourceUrl, saving, dirty, disabled, onSave, onAssistant, onPreview, canUndo, canRedo, onUndo, onRedo }) {
  return <header className="scene-editor-toolbar">
    <a className="editor-back" href={sourceUrl} aria-label="Source draft" title="Back to Script">←</a>
    <div className="editor-project-title"><span className="eyebrow">VIDEO STUDIO / EDITOR</span><h1>{project.title}</h1></div>
    <span role="status" className="editor-save-status">{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}</span>
    <div className="editor-history"><button aria-label="Undo" disabled={!canUndo} onClick={onUndo} title="Undo · Ctrl/Cmd+Z">↶</button>
      <button aria-label="Redo" disabled={!canRedo} onClick={onRedo} title="Redo · Ctrl/Cmd+Shift+Z / Ctrl+Y">↷</button></div>
    <div className="editor-project-settings">
      <PlannedButton aria-label="Aspect ratio">{project.width === project.height ? '1:1' : project.width > project.height ? '16:9' : '9:16'} ▾</PlannedButton>
      <PlannedButton aria-label="Resolution">{project.width} × {project.height} ▾</PlannedButton>
      <PlannedButton aria-label="Frame rate">{project.fps} fps ▾</PlannedButton><PlannedButton>Theme</PlannedButton>
    </div>
    <div className="editor-primary-actions"><button onClick={onAssistant}>✧ AI Assistant</button>
      <button onClick={onPreview}>▷ Preview</button><button disabled={disabled} onClick={onSave}>Save project</button>
      <PlannedButton>Export ↗</PlannedButton></div>
  </header>;
}

export function LibraryPanel({ tab, onTab, onCollapse, project, titles, ranges, selected, visuals, tracks, selectedVisual,
  onSelectScene, onSelectVisual, onAdd, onUpdate, references, onReferences, onPausePreview }) {
  const [previewTemplate, setPreviewTemplate] = useState(null);
  return <>
    {previewTemplate && <GalleryPreview key={previewTemplate.id} template={previewTemplate} onClose={() => setPreviewTemplate(null)} onAdd={onAdd} />}
    <div className="panel-heading"><strong>Library</strong><button onClick={onCollapse} aria-label="Collapse library">‹</button></div>
    <nav className="library-navigation" aria-label="Library tabs">
      {['Scenes', 'Gallery', 'Assets', 'Audio Library', 'Project Visuals'].map((name) =>
        <button key={name} aria-pressed={tab === name} onClick={() => onTab(name)}>{name}</button>)}
    </nav>
    <div className="library-content">
      {tab === 'Scenes' ? <>
        <div className="panel-heading"><h2>Scenes <span>{project.scenes.length}</span></h2><PlannedButton>+ Add</PlannedButton></div>
        {project.scenes.map((scene, index) => <button key={scene.id} className="library-scene-card"
          aria-label={'Library scene ' + (index + 1) + ': ' + titles[index]} aria-pressed={selected === index}
          onClick={() => onSelectScene(index)}>
          <span className="library-scene-thumbnail"><span>{String(index + 1).padStart(2, '0')}</span></span>
          <strong>{String(index + 1).padStart(2, '0')} · {titles[index]}</strong>
          <small>{frameTimecode(ranges[index].start, project.fps)} — {frameTimecode(ranges[index].end, project.fps)} · {(scene.durationFrames / project.fps).toFixed(1)}s</small>
          <span className="scene-card-narration">{scene.narration}</span>
          <small>Visuals: {visuals.some((visual) => visual.startFrame < ranges[index].end && visual.startFrame + visual.durationFrames > ranges[index].start) ? 'Draft' : 'Not generated'} · Voice: {scene.source.take ? 'Ready' : 'Not generated'}</small>
        </button>)}
      </> : tab === 'Gallery' || tab === 'Project Visuals' ? <VisualLibrary view={tab === 'Gallery' ? 'Gallery' : 'Layers'}
        visuals={visuals} tracks={tracks} selected={selectedVisual} onSelect={onSelectVisual} onAdd={onAdd} onUpdate={onUpdate}
        onPreview={(template) => { onPausePreview(); setPreviewTemplate(template); }}
        references={references} onReferences={onReferences} /> : <div className="library-empty">
        <span className="empty-symbol">{tab === 'Assets' ? '▧' : '♫'}</span><h2>{tab}</h2>
        <p>{tab === 'Assets' ? 'Images, video, SVG, fonts and source files live here.' : 'Voiceover, music, sound effects and ambient audio live here.'}</p>
        <PlannedButton>{tab === 'Assets' ? 'Import assets' : 'Import audio'}</PlannedButton>
        <small>Import and media management will be connected next.</small>
      </div>}
    </div>
  </>;
}

function GalleryPreview({ template, onClose, onAdd }) {
  const dialog = useRef(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const fps = 15;
  const total = template.defaultDurationFrames;
  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);
  const close = () => { dialog.current.close(); onClose(); };
  return <dialog ref={dialog} className="gallery-preview-dialog" aria-label={template.name + ' preview'}
    onCancel={(event) => { event.preventDefault(); close(); }} onKeyDown={(event) => {
      if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) event.stopPropagation();
    }}>
    <div className="panel-heading"><strong>{template.name}</strong><button autoFocus aria-label="Close preview" onClick={close}>Close</button></div>
    <p className="metadata">{template.format} · v{template.version} · {total} frames · {fps} fps · {total / fps}s</p>
    <div className="gallery-preview-viewport"><div className="gallery-template-stage" style={{ aspectRatio: `${template.width} / ${template.height}` }}>
      <VisualLayer source={template.source} frame={frame} fps={fps} title={template.name + ' template preview'} />
    </div></div>
    <label className="gallery-preview-scrubber">Frame {frame} / {total - 1}<input aria-label="Template frame" type="range" min="0" max={total - 1}
      value={frame} onChange={(event) => { setPlaying(false); setFrame(Number(event.target.value)); }} /></label>
    <PlaybackControls frame={frame} fps={fps} total={total} ranges={[{ start: 0, end: total }]} selected={0}
      onSeek={setFrame} playing={playing} onPlaying={setPlaying} scope="Template preview" timeLabel="Template timecode" sceneNavigation={false} />
    <div className="gallery-preview-actions"><button onClick={() => { onAdd(template); close(); }}>Add to canvas</button></div>
  </dialog>;
}

export function CanvasViewport({ tool, zoom, pan, onPan, children }) {
  const gesture = useRef(null);
  const finish = (event, cancel = false) => {
    const start = gesture.current;
    if (!start || (event.pointerId !== undefined && event.pointerId !== start.pointerId)) return;
    event.preventDefault(); event.stopPropagation();
    gesture.current = null;
    onPan(cancel ? start.pan : { x: start.pan.x + event.clientX - start.x, y: start.pan.y + event.clientY - start.y });
    if (event.currentTarget.hasPointerCapture(start.pointerId)) event.currentTarget.releasePointerCapture(start.pointerId);
  };
  return <div className="canvas-viewport" data-tool={tool} data-panning={Boolean(gesture.current)} tabIndex={-1}
    aria-label="Canvas viewport" onPointerDownCapture={(event) => {
      if (tool !== 'hand' || event.button !== 0 || gesture.current) return;
      event.preventDefault(); event.stopPropagation();
      event.currentTarget.focus({ preventScroll: true });
      gesture.current = { x: event.clientX, y: event.clientY, pan, pointerId: event.pointerId };
      event.currentTarget.setPointerCapture(event.pointerId);
      onPan({ ...pan });
    }} onPointerMoveCapture={(event) => {
      const start = gesture.current;
      if (!start || start.pointerId !== event.pointerId) return;
      event.preventDefault(); event.stopPropagation();
      onPan({ x: start.pan.x + event.clientX - start.x, y: start.pan.y + event.clientY - start.y });
    }} onPointerUpCapture={finish} onPointerCancelCapture={(event) => finish(event, true)}
    onLostPointerCapture={(event) => finish(event, true)} onKeyDownCapture={(event) => {
      if (event.key === 'Escape') finish(event, true);
    }} onClickCapture={(event) => {
      if (tool === 'hand') { event.preventDefault(); event.stopPropagation(); }
    }}>
    <div className="canvas-view" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100})` }}>{children}</div>
  </div>;
}

export function CanvasTools({ zoom, onZoom, tool, onTool, onFit, grid, onGrid, safe, onSafe, snap, onSnap, guides, onGuides, onAdd, canAlign = false, onAlign }) {
  const [addOpen, setAddOpen] = useState(false);
  const [alignOpen, setAlignOpen] = useState(null);
  const alignButton = useRef(null);
  const alignPanel = useRef(null);
  useEffect(() => {
    if (!alignOpen) return;
    if (!canAlign) { setAlignOpen(null); return; }
    alignPanel.current?.querySelector('[data-align]')?.focus();
    const outside = (event) => {
      if (!alignPanel.current?.contains(event.target) && !alignButton.current?.contains(event.target)) setAlignOpen(null);
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation();
      setAlignOpen(null); alignButton.current?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape, true); };
  }, [alignOpen, canAlign]);
  return <div className="canvas-toolbar" aria-label="Canvas toolbar">
    <button aria-label="Select" aria-pressed={tool === 'select'} title="Select visual" onClick={() => onTool('select')}>↖ <span>Select</span></button>
    <button aria-pressed={tool === 'hand'} title="Pan the canvas view" onClick={() => onTool('hand')}>Hand</button>
    <span className="toolbar-rule" /><button aria-expanded={addOpen} onClick={() => setAddOpen(!addOpen)}>+ Add Visual</button>
    {addOpen && <div className="add-visual-menu" aria-label="Add visual methods">
      <div className="panel-heading"><strong>Add Visual</strong><button aria-label="Close add visual menu" onClick={() => setAddOpen(false)}>×</button></div>
      {['Generate with AI', 'Create HTML / CSS / JS', 'Create SVG', 'Create Manim', 'Import Image', 'Import Video', 'Add Text', 'Add Shape'].map((name) =>
        <PlannedButton key={name}>{name}</PlannedButton>)}
      <button onClick={() => { onAdd(); setAddOpen(false); }}>Choose from Gallery</button>
    </div>}
    <PlannedButton>Text</PlannedButton><PlannedButton>Shape</PlannedButton>
    <div className="canvas-view-tools"><button ref={alignButton} disabled={!canAlign} aria-haspopup="dialog" aria-expanded={Boolean(alignOpen && canAlign)}
      title="Align the selected visual to the canvas" onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        setAlignOpen(alignOpen ? null : { left: Math.max(8, Math.min(bounds.left, window.innerWidth - 228)),
          top: Math.max(8, Math.min(bounds.bottom + 6, window.innerHeight - 220)) });
      }}>Align</button>
      {alignOpen && canAlign && <div ref={alignPanel} role="dialog" aria-label="Align visual to canvas" className="canvas-align-menu" style={alignOpen}>
        <div className="panel-heading"><strong>Align to canvas</strong><button aria-label="Close alignment" onClick={() => { setAlignOpen(null); alignButton.current?.focus(); }}>×</button></div>
        <div className="canvas-align-actions">{['left', 'center', 'right', 'top', 'middle', 'bottom'].map((alignment) =>
          <button key={alignment} data-align={alignment} aria-label={'Align ' + alignment}
            onClick={() => { onAlign(alignment); setAlignOpen(null); alignButton.current?.focus(); }}>{alignment}</button>)}</div>
      </div>}
      <button aria-pressed={snap} onClick={() => onSnap(!snap)} title="Snap dragged visuals to canvas and visual anchors · Alt bypasses">Snap</button>
      <button aria-pressed={guides} onClick={() => onGuides(!guides)} title="Show alignment guides while snapping">Guides</button>
      <button aria-pressed={grid} onClick={() => onGrid(!grid)}>Grid</button><button aria-pressed={safe} onClick={() => onSafe(!safe)}>Safe Area</button>
      <label className="canvas-zoom-label">Zoom<select aria-label="Canvas zoom" value={zoom} onChange={(event) => onZoom(Number(event.target.value))}>
        {[50, 75, 100, 125, 150, 200].map((value) => <option key={value} value={value}>{value}%</option>)}</select></label>
      <button onClick={onFit}>Fit</button>
    </div>
  </div>;
}

export function PlaybackControls({ frame, fps, total, ranges, selected, onSeek, playing, onPlaying, scope = 'Project preview', timeLabel = 'Project timecode', sceneNavigation = true }) {
  const [loop, setLoop] = useState(false);
  const current = useRef(frame);
  const seek = useRef(onSeek);
  seek.current = onSeek;
  useEffect(() => { current.current = frame; }, [frame]);
  useEffect(() => {
    if (!playing) return;
    let request;
    let previous = performance.now();
    let elapsed = 0;
    const tick = (now) => {
      elapsed += (now - previous) * fps / 1000;
      previous = now;
      const advance = Math.floor(elapsed);
      if (advance > 0) {
        elapsed -= advance;
        const next = current.current + advance;
        if (next >= total && !loop) { seek.current(total - 1); onPlaying(false); return; }
        current.current = next % total;
        seek.current(current.current);
      }
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [playing, fps, total, loop]);
  return <div className="canvas-playback" aria-label="Playback controls">
    <span className="playback-scope">{scope} <small>Visuals only</small></span>
    <div className="playback-transport">
      {sceneNavigation && <button aria-label="Previous scene" disabled={selected === 0} onClick={() => onSeek(ranges[selected - 1].start)}>Ⅰ‹</button>}
      <button aria-label="Previous frame" disabled={frame === 0} onClick={() => onSeek(frame - 1)}>‹</button>
      <button className="play-toggle" aria-label={playing ? 'Pause' : 'Play'} onClick={() => {
        if (!playing && frame === total - 1) onSeek(0);
        onPlaying(!playing);
      }}>{playing ? 'Ⅱ' : '▶'}</button>
      <button aria-label="Next frame" disabled={frame === total - 1} onClick={() => onSeek(frame + 1)}>›</button>
      {sceneNavigation && <button aria-label="Next scene" disabled={selected === ranges.length - 1} onClick={() => onSeek(ranges[selected + 1].start)}>›Ⅰ</button>}
    </div>
    <div className="playback-time"><output aria-label={timeLabel}>{frameTimecode(frame, fps)}</output><span> / {frameTimecode(total, fps)}</span></div>
    <button aria-label="Loop playback" aria-pressed={loop} onClick={() => setLoop(!loop)}>↻</button>
  </div>;
}

export function InspectorTabs({ tab, onTab }) {
  return <nav className="inspector-tabs" aria-label="Inspector tabs">
    {['Transform', 'Timing', 'Style', 'Parameters', 'Animation', 'Source Code', 'AI Assistant'].map((name) =>
      <button key={name} aria-pressed={tab === name} onClick={() => onTab(name)}>{name}</button>)}
  </nav>;
}

export function InspectorPlaceholder({ tab, scene, visual, references }) {
  if (tab === 'AI Assistant') return <div className="inspector-section"><h3>✧ AI Assistant</h3>
    <p className="metadata">{scene} {visual ? ' / ' + visual.name + ' / ' + visual.engine : '/ Scene context'}</p>
    <label>Edit scope<select disabled><option>{visual ? 'Selected visual' : 'Current scene'}</option></select></label>
    <label>References<input value={references.join(', ') || 'Choose references in Gallery'} readOnly /></label>
    <label>Describe changes<textarea rows={6} placeholder="Describe what you want to create or change…" /></label>
    <PlannedButton>Generate Changes</PlannedButton><p className="metadata">AI proposals and Accept / Reject will be connected later.</p>
  </div>;
  return <div className="inspector-section"><h3>{tab}</h3><p className="metadata">{tab === 'Parameters'
    ? 'Visual parameters will appear here from the visual’s parameter schema.' : tab === 'Animation'
      ? 'Animate position, scale, rotation and opacity with keyframes.' : 'Colors, typography and effects will appear here for supported visuals.'}</p>
    {tab === 'Animation' ? <><label>Property<select disabled><option>Position X</option></select></label>
      <div className="keyframe-table"><span>Time</span><span>Value</span><span>Easing</span></div><PlannedButton>+ Add Keyframe</PlannedButton></> :
      <p className="empty-state-note">{visual ? 'Integration planned' : 'Select a visual to edit its ' + tab.toLowerCase() + '.'}</p>}
  </div>;
}
