import React, { useEffect, useState } from 'react';
import { SceneTimeline } from './scene-timeline.jsx';
import { VisualCanvas, VisualInspector } from './visual-workspace.jsx';
import { instantiateVisual } from './visual-gallery.mjs';
import { validateVisuals } from './visual-instances.mjs';
import { EditorTopbar, LibraryPanel, CanvasTools, PlaybackControls, PanelDivider,
  InspectorTabs, InspectorPlaceholder } from './editor-layout.jsx';

async function projectRequest(id, body) {
  if (!id) throw new Error('Open a saved draft to enter the Editor.');
  const response = await fetch('/api/editor-projects/' + encodeURIComponent(id), body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : undefined);
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || 'Project unavailable.');
    error.conflict = response.status === 409;
    throw error;
  }
  return result;
}

export function SceneManager() {
  const id = new URLSearchParams(window.location.search).get('project');
  const [project, setProject] = useState(null);
  const [titles, setTitles] = useState([]);
  const [visuals, setVisuals] = useState([]);
  const [references, setReferences] = useState([]);
  const [selectedVisual, setSelectedVisual] = useState(null);
  const [selected, setSelected] = useState(0);
  const [frame, setFrame] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [libraryTab, setLibraryTab] = useState('Gallery');
  const [inspectorTab, setInspectorTab] = useState('Transform');
  const [leftWidth, setLeftWidth] = useState(300);
  const [rightWidth, setRightWidth] = useState(330);
  const [timelineHeight, setTimelineHeight] = useState(() => Math.round(window.innerHeight * .35));
  const [leftClosed, setLeftClosed] = useState(false);
  const [rightClosed, setRightClosed] = useState(false);
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [grid, setGrid] = useState(false);
  const [safeArea, setSafeArea] = useState(false);
  const [playing, setPlaying] = useState(false);
  const dirty = Boolean(project && (titles.some((title, index) => title !== project.scenes[index].title) ||
    JSON.stringify(visuals) !== JSON.stringify(project.visuals || []) ||
    JSON.stringify(references) !== JSON.stringify(project.references || [])));
  const visualIssue = project ? validateVisuals(visuals, project.scenes) : '';
  const invalid = titles.some((title) => !title.trim()) || Boolean(visualIssue);

  useEffect(() => {
    document.title = 'Video Studio · Scene Editor';
    let current = true;
    projectRequest(id).then((loaded) => {
      if (!current) return;
      setProject(loaded);
      setTitles(loaded.scenes.map(({ title }) => title));
      setVisuals(loaded.visuals || []);
      setReferences(loaded.references || []);
    }).catch((failure) => { if (current) setError(failure.message); });
    return () => { current = false; };
  }, [id]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      const saved = await projectRequest(id, { revision: project.revision, titles, visuals, references });
      setProject(saved);
      setTitles(saved.scenes.map(({ title }) => title));
      setVisuals(saved.visuals || []);
      setReferences(saved.references || []);
      setConflict(false);
    } catch (failure) {
      setError(failure.message);
      setConflict(Boolean(failure.conflict));
    } finally { setSaving(false); }
  }

  async function reload() {
    if (dirty && !window.confirm('Discard your unsaved edits and load the saved project?')) return;
    setSaving(true);
    try {
      const saved = await projectRequest(id);
      setProject(saved);
      setTitles(saved.scenes.map(({ title }) => title));
      setVisuals(saved.visuals || []);
      setReferences(saved.references || []);
      setSelectedVisual(null);
      setConflict(false);
      setError('');
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }

  if (!project) return <main><a href="/new-video">New video</a>
    {error ? <p role="alert">{error}</p> : <p role="status">Loading project…</p>}</main>;
  const scene = project.scenes[selected];
  let startFrame = 0;
  const ranges = project.scenes.map((scene) => {
    const start = startFrame;
    startFrame += scene.durationFrames;
    return { start, end: startFrame };
  });
  const sourceUrl = '/new-video?draft=' + encodeURIComponent(project.sourceDraftId);
  function selectScene(index) {
    setSelected(index);
    setFrame(ranges[index].start);
    setSelectedVisual(null);
  }
  function seek(next) {
    setFrame(next);
    const index = ranges.findIndex(({ start, end }) => start <= next && next < end);
    if (index !== selected) setSelectedVisual(null);
    setSelected(index);
  }
  const sceneVisuals = visuals.filter((visual) => visual.sceneId === scene.id);
  const visual = sceneVisuals.find(({ id }) => id === selectedVisual);
  const updateVisual = (id, patch) => setVisuals((previous) => previous.map((item) => item.id === id ? { ...item, ...patch } : item));
  function addVisual(template, position = { x: (project.width - template.width) / 2, y: (project.height - template.height) / 2 }) {
    const added = instantiateVisual(template, scene, frame - ranges[selected].start, position);
    added.zIndex = Math.max(-1, ...sceneVisuals.map((item) => item.zIndex)) + 1;
    setVisuals((previous) => [...previous, added]);
    setSelectedVisual(added.id);
    setInspectorTab('Transform');
    setRightClosed(false);
  }
  function selectVisual(id) {
    const instance = visuals.find((item) => item.id === id);
    if (instance && instance.sceneId !== scene.id) {
      selectScene(project.scenes.findIndex((item) => item.id === instance.sceneId));
    }
    setSelectedVisual(id);
    setInspectorTab('Transform');
  }
  return <div className="scene-editor" style={{ '--library-width': leftClosed ? '42px' : leftWidth + 'px',
    '--inspector-width': rightClosed ? '42px' : rightWidth + 'px', '--timeline-height': timelineHeight + 'px' }}>
    <EditorTopbar project={project} sourceUrl={sourceUrl} saving={saving} dirty={dirty}
      disabled={saving || !dirty || invalid || conflict} onSave={save}
      onAssistant={() => { setRightClosed(false); setInspectorTab('AI Assistant'); }}
      onPreview={() => setPlaying(!playing)} />
    {error && <div className="scene-editor-error"><p role="alert">{error}</p>
      {conflict && <button disabled={saving} onClick={reload}>Reload saved project</button>}</div>}
    <div className="scene-editor-workspace" inert={saving}>
      <aside className="scene-editor-panel visual-library" aria-label="Gallery and layers">
        {leftClosed ? <button className="collapsed-panel-button" aria-label="Expand library" onClick={() => setLeftClosed(false)}>Library ›</button> :
          <LibraryPanel tab={libraryTab} onTab={setLibraryTab} onCollapse={() => setLeftClosed(true)}
            project={project} titles={titles} ranges={ranges} selected={selected} visuals={visuals}
            selectedVisual={selectedVisual} onSelectScene={selectScene} onSelectVisual={selectVisual}
            onAdd={addVisual} onUpdate={updateVisual} references={references} onReferences={setReferences} />}
      </aside>
      <PanelDivider label="Library width" value={leftWidth} min={250} max={440} onChange={setLeftWidth} />
      <section className="scene-editor-canvas-panel" aria-label="Scene canvas">
        <CanvasTools zoom={canvasZoom} onZoom={setCanvasZoom} grid={grid} onGrid={setGrid} safe={safeArea}
          onSafe={setSafeArea} onAdd={() => { setLeftClosed(false); setLibraryTab('Gallery'); }} />
        <div className="canvas-context"><span>{titles[selected] || 'Unnamed scene'}</span><span>{project.width} × {project.height} · {project.fps} fps</span></div>
        <div className="canvas-viewport"><div className="canvas-view" style={{ transform: `scale(${canvasZoom / 100})` }}>
        <VisualCanvas project={project} visuals={sceneVisuals} frame={frame - ranges[selected].start} showGrid={grid} safeArea={safeArea}
          selected={selectedVisual} onSelect={setSelectedVisual} onUpdate={updateVisual} onAdd={addVisual}
          title={titles[selected] || 'Unnamed scene'} />
        </div></div>
        <PlaybackControls frame={frame} fps={project.fps} total={ranges.at(-1).end} ranges={ranges} selected={selected}
          onSeek={seek} playing={playing} onPlaying={setPlaying} />
      </section>
      <PanelDivider label="Inspector width" value={rightWidth} min={280} max={460} onChange={setRightWidth} reverse />
      <aside className="scene-editor-panel intake-panel" aria-label="Scene inspector">
        <div className="panel-heading"><strong>{rightClosed ? '' : 'Inspector'}</strong><button aria-label={rightClosed ? 'Expand inspector' : 'Collapse inspector'}
          onClick={() => setRightClosed(!rightClosed)}>{rightClosed ? '‹' : '›'}</button></div>
        {!rightClosed && <><InspectorTabs tab={inspectorTab} onTab={setInspectorTab} />
        <div className="inspector-content">
        {visual && ['Transform', 'Timing', 'Source Code'].includes(inspectorTab) && <VisualInspector visual={visual} tab={inspectorTab} onUpdate={(patch) => updateVisual(visual.id, patch)}
          onRemove={() => { setVisuals((previous) => previous.filter(({ id }) => id !== visual.id)); setSelectedVisual(null); }} />}
        {visualIssue && <p role="alert">{visualIssue}</p>}
        {['Style', 'Parameters', 'Animation', 'AI Assistant'].includes(inspectorTab) && <InspectorPlaceholder tab={inspectorTab}
          scene={titles[selected]} visual={visual} references={references} />}
        {!visual && !['Style', 'Parameters', 'Animation', 'AI Assistant'].includes(inspectorTab) && <>
        <h2>Scene inspector</h2>
        <label>Scene name<input value={titles[selected]} disabled={saving}
          aria-invalid={!titles[selected].trim()} onChange={(event) =>
            setTitles((previous) => previous.with(selected, event.target.value))} /></label>
        {!titles[selected].trim() && <p role="alert">Enter a scene name.</p>}
        <h3>Narration</h3><p className="scene-editor-copy">{scene.narration}</p>
        <h3>Visual objective</h3><p className="scene-editor-copy">{scene.visualObjective}</p>
        <p>{scene.durationFrames} frames · {(scene.durationFrames / project.fps).toFixed(2)} s · {scene.state}</p>
        <details><summary>Draft visual references</summary>
          {Object.entries(scene.source.directions).map(([engine, direction]) => <p key={engine}>
            <strong>{engine}</strong> {direction || 'No direction supplied.'}</p>)}
          {(scene.source.visuals || scene.source.preview) &&
            <p>Generated source and preview references are saved with this scene. Open the source draft to review them.</p>}
        </details>
        </>}
        </div></>}
      </aside>
    </div>
    <PanelDivider label="Timeline height" orientation="horizontal" value={timelineHeight} min={180}
      max={Math.max(220, window.innerHeight * .6)} onChange={setTimelineHeight} reverse />
    <SceneTimeline scenes={project.scenes} titles={titles} fps={project.fps} ranges={ranges}
      visuals={visuals} selectedVisual={selectedVisual} onSelectVisual={selectVisual}
      selected={selected} frame={frame} onSeek={seek} onSelect={selectScene} />
  </div>;
}
