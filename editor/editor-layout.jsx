import React, { useEffect, useRef, useState } from 'react';
import { frameTimecode } from './scene-timeline.jsx';
import { VisualLibrary } from './visual-workspace.jsx';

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

export function EditorTopbar({ project, sourceUrl, saving, dirty, disabled, onSave, onAssistant, onPreview }) {
  return <header className="scene-editor-toolbar">
    <a className="editor-back" href={sourceUrl} aria-label="Source draft" title="Back to Script">←</a>
    <div className="editor-project-title"><span className="eyebrow">VIDEO STUDIO / EDITOR</span><h1>{project.title}</h1></div>
    <span role="status" className="editor-save-status">{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}</span>
    <div className="editor-history"><PlannedButton aria-label="Undo">↶</PlannedButton><PlannedButton aria-label="Redo">↷</PlannedButton></div>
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

export function LibraryPanel({ tab, onTab, onCollapse, project, titles, ranges, selected, visuals, selectedVisual,
  onSelectScene, onSelectVisual, onAdd, onUpdate, references, onReferences }) {
  return <>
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
          <small>Visuals: {visuals.some((visual) => visual.sceneId === scene.id) ? 'Draft' : 'Not generated'} · Voice: {scene.source.take ? 'Ready' : 'Not generated'}</small>
        </button>)}
      </> : tab === 'Gallery' || tab === 'Project Visuals' ? <VisualLibrary view={tab === 'Gallery' ? 'Gallery' : 'Layers'}
        visuals={visuals} selected={selectedVisual} onSelect={onSelectVisual} onAdd={onAdd} onUpdate={onUpdate}
        references={references} onReferences={onReferences} /> : <div className="library-empty">
        <span className="empty-symbol">{tab === 'Assets' ? '▧' : '♫'}</span><h2>{tab}</h2>
        <p>{tab === 'Assets' ? 'Images, video, SVG, fonts and source files live here.' : 'Voiceover, music, sound effects and ambient audio live here.'}</p>
        <PlannedButton>{tab === 'Assets' ? 'Import assets' : 'Import audio'}</PlannedButton>
        <small>Import and media management will be connected next.</small>
      </div>}
    </div>
  </>;
}

export function CanvasTools({ zoom, onZoom, grid, onGrid, safe, onSafe, onAdd }) {
  const [addOpen, setAddOpen] = useState(false);
  return <div className="canvas-toolbar" aria-label="Canvas toolbar">
    <button aria-pressed="true" title="Select visual">↖ <span>Select</span></button><PlannedButton>Hand</PlannedButton>
    <span className="toolbar-rule" /><button aria-expanded={addOpen} onClick={() => setAddOpen(!addOpen)}>+ Add Visual</button>
    {addOpen && <div className="add-visual-menu" aria-label="Add visual methods">
      <div className="panel-heading"><strong>Add Visual</strong><button aria-label="Close add visual menu" onClick={() => setAddOpen(false)}>×</button></div>
      {['Generate with AI', 'Create HTML / CSS / JS', 'Create SVG', 'Create Manim', 'Import Image', 'Import Video', 'Add Text', 'Add Shape'].map((name) =>
        <PlannedButton key={name}>{name}</PlannedButton>)}
      <button onClick={() => { onAdd(); setAddOpen(false); }}>Choose from Gallery</button>
    </div>}
    <PlannedButton>Text</PlannedButton><PlannedButton>Shape</PlannedButton>
    <div className="canvas-view-tools"><PlannedButton>Align</PlannedButton><PlannedButton>Snap</PlannedButton><PlannedButton>Guides</PlannedButton>
      <button aria-pressed={grid} onClick={() => onGrid(!grid)}>Grid</button><button aria-pressed={safe} onClick={() => onSafe(!safe)}>Safe Area</button>
      <label className="canvas-zoom-label">Zoom<select aria-label="Canvas zoom" value={zoom} onChange={(event) => onZoom(Number(event.target.value))}>
        {[50, 75, 100, 125, 150, 200].map((value) => <option key={value} value={value}>{value}%</option>)}</select></label>
      <button onClick={() => onZoom(100)}>Fit</button>
    </div>
  </div>;
}

export function PlaybackControls({ frame, fps, total, ranges, selected, onSeek, playing, onPlaying }) {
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
    <span className="playback-scope">Project preview <small>Visuals only</small></span>
    <div className="playback-transport">
      <button aria-label="Previous scene" disabled={selected === 0} onClick={() => onSeek(ranges[selected - 1].start)}>Ⅰ‹</button>
      <button aria-label="Previous frame" disabled={frame === 0} onClick={() => onSeek(frame - 1)}>‹</button>
      <button className="play-toggle" aria-label={playing ? 'Pause' : 'Play'} onClick={() => {
        if (!playing && frame === total - 1) onSeek(0);
        onPlaying(!playing);
      }}>{playing ? 'Ⅱ' : '▶'}</button>
      <button aria-label="Next frame" disabled={frame === total - 1} onClick={() => onSeek(frame + 1)}>›</button>
      <button aria-label="Next scene" disabled={selected === ranges.length - 1} onClick={() => onSeek(ranges[selected + 1].start)}>›Ⅰ</button>
    </div>
    <div className="playback-time"><output aria-label="Project timecode">{frameTimecode(frame, fps)}</output><span> / {frameTimecode(total, fps)}</span></div>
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
