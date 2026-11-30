import React, { useEffect, useState } from 'react';
import { SceneTimeline } from './scene-timeline.jsx';
import { VisualCanvas, VisualInspector } from './visual-workspace.jsx';
import { instantiateVisual } from './visual-gallery.mjs';
import { validateVisuals, sceneRanges, canSplitVisual, splitVisual, isVisualLocked, reorderVisualTracks, canDeleteEmptyTrack, nextVisualTrackName } from './visual-instances.mjs';
import { useEditorHistory } from './editor-history.js';
import { alignVisual } from './canvas-transforms.mjs';
import { EditorTopbar, LibraryPanel, CanvasTools, CanvasViewport, PlaybackControls, PanelDivider,
  InspectorTabs, InspectorPlaceholder } from './editor-layout.jsx';

const editable = (target) => target instanceof Element && (target.closest('input, textarea, select') || target.isContentEditable);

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
  const history = useEditorHistory();
  const { titles, visuals, tracks, references, selectedVisual } = history.document;
  const setField = (field) => (update) => history.change((document) => ({ ...document,
    [field]: typeof update === 'function' ? update(document[field]) : update }));
  const setTitles = setField('titles');
  const setTracks = setField('tracks');
  const setReferences = setField('references');
  const setSelectedVisual = history.select;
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
  const [canvasTool, setCanvasTool] = useState('select');
  const [canvasSnap, setCanvasSnap] = useState(false);
  const [canvasGuides, setCanvasGuides] = useState(true);
  const [canvasPan, setCanvasPan] = useState({ x: 0, y: 0 });
  const [grid, setGrid] = useState(false);
  const [safeArea, setSafeArea] = useState(false);
  const [playing, setPlaying] = useState(false);
  const dirty = Boolean(project && (titles.some((title, index) => title !== project.scenes[index].title) ||
    JSON.stringify(visuals) !== JSON.stringify(project.visuals || []) ||
    JSON.stringify(tracks) !== JSON.stringify(project.tracks) ||
    JSON.stringify(references) !== JSON.stringify(project.references || [])));
  const visualIssue = project ? validateVisuals(visuals, project.scenes, tracks) : '';
  const invalid = titles.some((title) => !title.trim()) || Boolean(visualIssue);

  useEffect(() => {
    const shortcut = (event) => {
      if (event.defaultPrevented || saving || history.inGesture || editable(event.target) || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      setPlaying(false);
      if (key === 'y' || event.shiftKey) history.redo(); else history.undo();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [saving, history.inGesture, history.undo, history.redo]);

  useEffect(() => {
    document.title = 'Video Studio · Scene Editor';
    let current = true;
    projectRequest(id).then((loaded) => {
      if (!current) return;
      setProject(loaded);
      history.reset(loaded);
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
      const saved = await projectRequest(id, { schemaVersion: 3, revision: project.revision, titles, visuals, tracks, references });
      setProject(saved);
      history.accept(saved);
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
      history.reset(saved);
      setConflict(false);
      setError('');
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }

  if (!project) return <main><a href="/new-video">New video</a>
    {error ? <p role="alert">{error}</p> : <p role="status">Loading project…</p>}</main>;
  const scene = project.scenes[selected];
  const ranges = sceneRanges(project.scenes);
  const sourceUrl = '/new-video?draft=' + encodeURIComponent(project.sourceDraftId);
  function selectScene(index) {
    setSelected(index);
    setFrame(ranges[index].start);
  }
  function seek(next) {
    setFrame(next);
    const index = ranges.findIndex(({ start, end }) => start <= next && next < end);
    setSelected(index);
  }
  const visual = visuals.find(({ id }) => id === selectedVisual);
  const selectionLocked = isVisualLocked(visual, tracks);
  function alignSelectedVisual(alignment) {
    if (selectionLocked || visualIssue || history.inGesture || saving) return;
    const patch = alignVisual(visual, alignment, project);
    if (!patch) return;
    setPlaying(false);
    updateVisual(visual.id, patch);
  }
  function splitSelectedVisual() {
    if (visualIssue || selectionLocked) return;
    const parts = splitVisual(visual, frame, crypto.randomUUID());
    if (!parts) return;
    setPlaying(false);
    history.change((document) => ({ ...document,
      visuals: document.visuals.flatMap((item) => item.id === visual.id ? parts : [item]), selectedVisual: parts[1].id }));
    setInspectorTab('Timing');
  }
  function duplicateSelectedVisual() {
    if (selectionLocked || visualIssue) return;
    const track = { id: crypto.randomUUID(), name: nextVisualTrackName(tracks), kind: 'visual' };
    const copy = { ...structuredClone(visual), id: crypto.randomUUID(), name: visual.name + ' (copy)', trackId: track.id };
    setPlaying(false);
    history.change((document) => ({ ...document,
      tracks: document.tracks.toSpliced(document.tracks.findIndex(({ id }) => id === visual.trackId) + 1, 0, track),
      visuals: [...document.visuals, copy], selectedVisual: copy.id }));
    setInspectorTab('Transform');
    setRightClosed(false);
    if (frame < copy.startFrame || frame >= copy.startFrame + copy.durationFrames) seek(copy.startFrame);
  }
  function removeSelectedVisual() {
    if (selectionLocked) return;
    setPlaying(false);
    history.change((document) => ({ ...document, visuals: document.visuals.filter(({ id }) => id !== visual.id), selectedVisual: null }));
    setInspectorTab('Transform');
  }
  const updateVisual = (id, patch) => history.change((document) => ({ ...document,
    visuals: document.visuals.map((item) => {
      if (item.id !== id || document.tracks.find((track) => track.id === item.trackId)?.locked) return item;
      if (item.locked && Object.keys(patch).some((key) => !['visible', 'locked'].includes(key))) return item;
      if (patch.trackId && document.tracks.find((track) => track.id === patch.trackId)?.locked) return item;
      return { ...item, ...patch };
    }) }));
  function addTrack() {
    const id = crypto.randomUUID();
    setTracks((previous) => [...previous, { id, name: nextVisualTrackName(previous), kind: 'visual' }]);
  }
  function deleteEmptyTrack(id) {
    if (saving || history.inGesture || !canDeleteEmptyTrack(tracks, visuals, id)) return;
    setPlaying(false);
    history.change((document) => canDeleteEmptyTrack(document.tracks, document.visuals, id)
      ? { ...document, tracks: document.tracks.filter((track) => track.id !== id) } : document);
  }
  function moveTrack(id, direction) {
    if (saving || history.inGesture) return;
    setPlaying(false);
    setTracks((previous) => reorderVisualTracks(previous, id, direction));
  }
  function addVisual(template, position = { x: (project.width - template.width) / 2, y: (project.height - template.height) / 2 }, placement) {
    if (saving || history.inGesture) return;
    const destination = placement && tracks.find((item) => item.id === placement.trackId);
    if (placement && (!destination || destination.locked)) return;
    const track = { id: crypto.randomUUID(), name: nextVisualTrackName(tracks), kind: 'visual' };
    const target = destination || tracks.find((item) => !item.locked && item.visible !== false && !visuals.some((visual) => visual.trackId === item.id));
    const added = instantiateVisual(template, (target || track).id, placement?.startFrame ?? frame, ranges.at(-1).end, position);
    added.zIndex = Math.max(-1, ...visuals.map((item) => item.zIndex)) + 1;
    setPlaying(false);
    history.change((document) => ({ ...document, tracks: target ? document.tracks : [...document.tracks, track],
      visuals: [...document.visuals, added], selectedVisual: added.id }));
    setInspectorTab('Transform');
    setRightClosed(false);
    if (placement) seek(added.startFrame);
  }
  function selectVisual(id, seekToVisual = true) {
    const instance = visuals.find((item) => item.id === id);
    if (seekToVisual && instance && (frame < instance.startFrame || frame >= instance.startFrame + instance.durationFrames)) seek(instance.startFrame);
    setSelectedVisual(id);
    setInspectorTab('Transform');
  }
  function undo() { if (saving) return; setPlaying(false); history.undo(); }
  function redo() { if (saving) return; setPlaying(false); history.redo(); }
  const beginGesture = () => { setPlaying(false); history.begin('gesture'); };
  const endGesture = () => history.end('gesture');
  const cancelGesture = () => history.cancel('gesture');
  return <div className="scene-editor" onFocusCapture={(event) => { if (editable(event.target)) history.begin('field'); }}
    onBlurCapture={(event) => { if (editable(event.target)) history.end('field'); }}
    style={{ '--library-width': leftClosed ? '42px' : leftWidth + 'px',
    '--inspector-width': rightClosed ? '42px' : rightWidth + 'px', '--timeline-height': timelineHeight + 'px' }}>
    <EditorTopbar project={project} sourceUrl={sourceUrl} saving={saving} dirty={dirty}
      disabled={saving || history.inGesture || !dirty || invalid || conflict} onSave={save}
      canUndo={!saving && history.canUndo} canRedo={!saving && history.canRedo} onUndo={undo} onRedo={redo}
      onAssistant={() => { setRightClosed(false); setInspectorTab('AI Assistant'); }}
      onPreview={() => setPlaying(!playing)} />
    {error && <div className="scene-editor-error"><p role="alert">{error}</p>
      {conflict && <button disabled={saving} onClick={reload}>Reload saved project</button>}</div>}
    <div className="scene-editor-workspace" inert={saving}>
      <aside className="scene-editor-panel visual-library" aria-label="Gallery and layers">
        {leftClosed ? <button className="collapsed-panel-button" aria-label="Expand library" onClick={() => setLeftClosed(false)}>Library ›</button> :
          <LibraryPanel tab={libraryTab} onTab={setLibraryTab} onCollapse={() => setLeftClosed(true)}
            onPausePreview={() => setPlaying(false)}
            project={project} titles={titles} ranges={ranges} selected={selected} visuals={visuals} tracks={tracks}
            selectedVisual={selectedVisual} onSelectScene={selectScene} onSelectVisual={selectVisual}
            onAdd={addVisual} onUpdate={updateVisual} references={references} onReferences={setReferences} />}
      </aside>
      <PanelDivider label="Library width" value={leftWidth} min={250} max={440} onChange={setLeftWidth} />
      <section className="scene-editor-canvas-panel" aria-label="Scene canvas">
        <CanvasTools zoom={canvasZoom} onZoom={setCanvasZoom} grid={grid} onGrid={setGrid} safe={safeArea}
          snap={canvasSnap} onSnap={setCanvasSnap} guides={canvasGuides} onGuides={setCanvasGuides}
          tool={canvasTool} onTool={setCanvasTool} onFit={() => { setCanvasZoom(100); setCanvasPan({ x: 0, y: 0 }); }}
          canAlign={!selectionLocked && !visualIssue && !history.inGesture} onAlign={alignSelectedVisual}
          onSafe={setSafeArea} onAdd={() => { setLeftClosed(false); setLibraryTab('Gallery'); }} />
        <div className="canvas-context"><span>{titles[selected] || 'Unnamed scene'}</span><span>{project.width} × {project.height} · {project.fps} fps</span></div>
        <CanvasViewport tool={canvasTool} zoom={canvasZoom} pan={canvasPan} onPan={setCanvasPan}>
        <VisualCanvas project={project} visuals={visuals} tracks={tracks} frame={frame} showGrid={grid} safeArea={safeArea}
          snapping={canvasSnap} showGuides={canvasGuides}
          onBeginEdit={beginGesture} onEndEdit={endGesture} onCancelEdit={cancelGesture}
          selected={selectedVisual} onSelect={setSelectedVisual} onUpdate={updateVisual} onAdd={addVisual}
          title={titles[selected] || 'Unnamed scene'} />
        </CanvasViewport>
        <PlaybackControls frame={frame} fps={project.fps} total={ranges.at(-1).end} ranges={ranges} selected={selected}
          onSeek={seek} playing={playing} onPlaying={setPlaying} />
      </section>
      <PanelDivider label="Inspector width" value={rightWidth} min={280} max={460} onChange={setRightWidth} reverse />
      <aside className="scene-editor-panel intake-panel" aria-label="Scene inspector">
        <div className="panel-heading"><strong>{rightClosed ? '' : 'Inspector'}</strong><button aria-label={rightClosed ? 'Expand inspector' : 'Collapse inspector'}
          onClick={() => setRightClosed(!rightClosed)}>{rightClosed ? '‹' : '›'}</button></div>
        {!rightClosed && <><InspectorTabs tab={inspectorTab} onTab={setInspectorTab} />
        <div className="inspector-content">
        {visual && ['Transform', 'Timing', 'Source Code'].includes(inspectorTab) && <VisualInspector visual={visual} tracks={tracks} tab={inspectorTab} onUpdate={(patch) => updateVisual(visual.id, patch)}
          onRemove={removeSelectedVisual} />}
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
    <SceneTimeline disabled={saving} scenes={project.scenes} titles={titles} fps={project.fps} ranges={ranges}
      onBeginEdit={beginGesture} onEndEdit={endGesture} onCancelEdit={cancelGesture}
      visuals={visuals} tracks={tracks} onRenameTrack={(id, name) => setTracks((previous) => previous.map((track) => track.id === id ? { ...track, name } : track))}
      onUpdateTrack={(id, patch) => setTracks((previous) => previous.map((track) => track.id === id ? { ...track, ...patch } : track))}
      onMoveTrack={moveTrack}
      onDeleteTrack={deleteEmptyTrack}
      onAddTrack={addTrack}
      onAddTemplate={(template, placement) => addVisual(template, undefined, placement)}
      selectedVisual={selectedVisual} onSelectVisual={selectVisual}
      canSplit={!selectionLocked && !visualIssue && canSplitVisual(visual, frame)} onSplit={splitSelectedVisual}
      canDelete={!selectionLocked} onDelete={removeSelectedVisual}
      canDuplicate={!selectionLocked && !visualIssue} onDuplicate={duplicateSelectedVisual}
      onUpdateVisual={(id, patch) => { setPlaying(false); updateVisual(id, patch); }}
      selected={selected} frame={frame} onSeek={seek} onSelect={selectScene} />
  </div>;
}
