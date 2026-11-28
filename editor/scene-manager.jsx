import React, { useEffect, useState } from 'react';
import { SceneTimeline, frameTimecode } from './scene-timeline.jsx';
import { VisualLibrary, VisualCanvas, VisualInspector } from './visual-workspace.jsx';
import { instantiateVisual } from './visual-gallery.mjs';
import { validateVisuals } from './visual-instances.mjs';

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
  }
  return <div className="scene-editor">
    <header className="scene-editor-toolbar">
      <div><h1>{project.title}</h1><span className="metadata">{project.width} × {project.height} · {project.fps} fps</span></div>
      <div className="intake-actions">
        <a href={sourceUrl}>Source draft</a>
        <span role="status">{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}</span>
        <button type="button" disabled={saving || !dirty || invalid || conflict} onClick={save}>Save project</button>
      </div>
    </header>
    {error && <div className="scene-editor-error"><p role="alert">{error}</p>
      {conflict && <button disabled={saving} onClick={reload}>Reload saved project</button>}</div>}
    <nav className="scene-strip" aria-label="Scenes">
      {project.scenes.map((item, index) => <button key={item.id} aria-pressed={index === selected}
        onClick={() => selectScene(index)}>
        <span className="scene-thumbnail" aria-hidden="true" />
        <strong>{titles[index] || 'Unnamed scene'}</strong>
        <span>{(item.durationFrames / project.fps).toFixed(2)} s · {item.state}</span>
      </button>)}
    </nav>
    <div className="scene-editor-workspace" inert={saving}>
      <aside className="scene-editor-panel visual-library" aria-label="Gallery and layers">
        <VisualLibrary visuals={sceneVisuals} selected={selectedVisual} onSelect={setSelectedVisual}
          onAdd={addVisual} onUpdate={updateVisual} references={references} onReferences={setReferences} />
      </aside>
      <section className="scene-editor-canvas-panel" aria-label="Scene canvas">
        <div className="scene-canvas-heading"><h2>{titles[selected] || 'Unnamed scene'}</h2>
          <output aria-label="Scene timecode">{frameTimecode(frame - ranges[selected].start, project.fps)}</output></div>
        <VisualCanvas project={project} visuals={sceneVisuals} frame={frame - ranges[selected].start}
          selected={selectedVisual} onSelect={setSelectedVisual} onUpdate={updateVisual} onAdd={addVisual}
          title={titles[selected] || 'Unnamed scene'} />
        <p className="metadata">Transparent canvas · {project.width} × {project.height}</p>
      </section>
      <aside className="scene-editor-panel intake-panel" aria-label="Scene inspector">
        {visual && <VisualInspector visual={visual} onUpdate={(patch) => updateVisual(visual.id, patch)}
          onRemove={() => { setVisuals((previous) => previous.filter(({ id }) => id !== visual.id)); setSelectedVisual(null); }} />}
        {visualIssue && <p role="alert">{visualIssue}</p>}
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
      </aside>
    </div>
    <SceneTimeline scenes={project.scenes} titles={titles} fps={project.fps} ranges={ranges}
      visuals={visuals} selectedVisual={selectedVisual} onSelectVisual={setSelectedVisual}
      selected={selected} frame={frame} onSeek={seek} onSelect={selectScene} />
  </div>;
}
