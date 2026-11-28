import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Captions, ExportResult, FramingForm, HookAudioForm, HookForm, Preview, SubtitleForm, Timeline, TrimForm } from './panels.jsx';
import { framingAt, normalizeKeyframes } from './framing.mjs';
import { sceneAt, sourceFrame, usePlayback } from './playback.js';
import { NewVideo } from './new-video.jsx';
import { SceneManager } from './scene-manager.jsx';
import { DraftCapture } from './scene-visuals.jsx';
import './editor.css';
import './editor-layout.css';

async function loadProject(signal) {
  const response = await fetch('/pilot', { signal });
  if (!response.ok) throw new Error('Pilot metadata unavailable');
  return response.json();
}

async function send(path, method, body) {
  const response = await fetch(path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return { ok: response.ok, status: response.status, data: await response.json() };
}

function trimValues(scene) {
  return { first: String(scene.inFrame), last: String(scene.outFrame) };
}

function subtitlePatch(values, subtitles, index, duration) {
  const start = values.start === '' ? NaN : Number(values.start) * 1000;
  const end = values.end === '' ? NaN : Number(values.end) * 1000;
  const startMs = Math.round(start);
  const endMs = Math.round(end);
  const valid = Math.abs(start - startMs) < 1e-6 && Math.abs(end - endMs) < 1e-6 &&
    Boolean(values.text.trim()) && startMs < endMs &&
    startMs >= (subtitles[index - 1]?.endMs ?? 0) &&
    endMs <= (subtitles[index + 1]?.startMs ?? duration * 1000);
  return valid ? { ...subtitles[index], startMs, endMs, text: values.text } : null;
}

function Editor() {
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startFrame, setStartFrame] = useState(0);
  const [subtitles, setSubtitles] = useState([]);
  const [cueIndex, setCueIndex] = useState(-1);
  const [subtitleValues, setSubtitleValues] = useState(null);
  const [subtitleValid, setSubtitleValid] = useState(true);
  const [subtitleStatus, setSubtitleStatus] = useState('');
  const [conflict, setConflict] = useState(false);
  const [trimIndex, setTrimIndex] = useState(-1);
  const [trimDraft, setTrimDraft] = useState(null);
  const [trimStatus, setTrimStatus] = useState('');
  const [framingDraft, setFramingDraft] = useState(undefined);
  const [framingStatus, setFramingStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [downloads, setDownloads] = useState(null);
  const [hook, setHook] = useState(null);
  const [hookStatus, setHookStatus] = useState('');
  const [hookAudioStatus, setHookAudioStatus] = useState('');
  const playback = usePlayback(project, startFrame);
  const ready = playback.ready && !loading;
  const scene = sceneAt(project, playback.frame);
  const sourceMs = sourceFrame(project, playback.frame) * 1000 / (project?.fps ?? 30) + 1e-7;
  const currentCue = subtitles.findIndex(({ startMs, endMs }) => startMs <= sourceMs && sourceMs < endMs);
  const trimScene = project?.scenes[trimIndex];
  const framingValues = framingDraft === undefined ? trimScene?.keyframes : framingDraft;
  const draftKeys = framingDraft?.map((key) => Object.fromEntries(Object.entries(key)
    .map(([field, value]) => [field, value === '' ? NaN : Number(value)])));
  const validKeys = trimScene && normalizeKeyframes(draftKeys, trimScene);
  const framingDirty = framingDraft !== undefined;
  const previewKeys = scene === trimScene && framingDirty
    ? framingDraft === null ? undefined : validKeys ?? scene?.keyframes
    : scene?.keyframes;
  const framing = framingAt(previewKeys, sourceFrame(project, playback.frame));
  const subtitleDirty = Boolean(project && JSON.stringify(subtitles) !== JSON.stringify(project.subtitles));
  const trimDirty = Boolean(trimScene && (trimDraft?.first !== String(trimScene.inFrame) ||
    trimDraft?.last !== String(trimScene.outFrame)));
  const inFrame = Number(trimDraft?.first || NaN);
  const outFrame = Number(trimDraft?.last || NaN);
  const validTrim = trimScene && Number.isInteger(inFrame) && Number.isInteger(outFrame) &&
    inFrame >= trimScene.startFrame && inFrame < outFrame && outFrame <= trimScene.endFrame;
  const canSaveTrim = ready && !saving && validTrim && trimDirty && subtitleValid && !subtitleDirty && !framingDirty;
  const canSaveSubtitles = ready && !saving && subtitleValid && subtitleDirty;
  const canSaveFraming = ready && !saving && framingDirty && (framingDraft === null || Boolean(validKeys));
  const needsSave = trimDirty || subtitleDirty || !subtitleValid || framingDirty;
  const canExport = ready && !saving && !exporting && !needsSave;

  function applyProject(next, reopenScene = -1) {
    const reopened = next?.scenes[reopenScene];
    setProject(next);
    setStartFrame(reopened?.timelineStart ?? 0);
    setSubtitles(next?.subtitles ?? []);
    setCueIndex(-1);
    setSubtitleValues(null);
    setSubtitleValid(true);
    setSubtitleStatus('');
    setConflict(false);
    setTrimIndex(reopened ? reopenScene : -1);
    setTrimDraft(reopened ? trimValues(reopened) : null);
    setTrimStatus('');
    setFramingDraft(undefined);
    setFramingStatus('');
  }

  useEffect(() => {
    const controller = new AbortController();
    loadProject(controller.signal).then((next) => {
      applyProject(next);
      setLoading(false);
    }, () => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!project?.videoSource) return;
    const controller = new AbortController();
    fetch('/pilot/hook', { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error('Could not open the Hook source.');
      const next = await response.json();
      if (!controller.signal.aborted) setHook(next);
    }).catch(() => {
      if (!controller.signal.aborted) setHookStatus('Could not open the Hook source.');
    });
    return () => controller.abort();
  }, [project?.videoSource]);

  async function reloadProject() {
    setLoading(true);
    playback.videoProps.ref.current.pause();
    try {
      applyProject(await loadProject());
    } catch {
      applyProject(null);
    } finally {
      setLoading(false);
    }
  }

  function selectScene(index) {
    if (saving) return;
    const selected = project.scenes[index];
    if (framingDirty && index !== trimIndex) {
      playback.seek(selected.timelineStart);
      setFramingStatus('Save or discard the framing draft to edit another scene.');
      return;
    }
    if (index !== trimIndex) {
      setFramingDraft(undefined);
      setFramingStatus('');
    }
    setTrimIndex(index);
    setTrimDraft(trimValues(selected));
    setTrimStatus('');
    playback.seek(selected.timelineStart);
  }

  async function saveFraming(event) {
    event.preventDefault();
    if (!canSaveFraming) return;
    setSaving(true);
    try {
      const { ok, data } = await send('/pilot/framing', 'PUT', {
        expectedRevision: project.revision, sceneIndex: trimIndex,
        keyframes: framingDraft === null ? null : validKeys,
      });
      if (!ok) {
        setFramingStatus(data.error);
        return;
      }
      setStartFrame(playback.frame);
      setProject({ ...project, revision: data.revision, scenes: project.scenes.map((item, index) =>
        index === trimIndex ? { ...item, keyframes: data.keyframes ?? undefined } : item) });
      setFramingDraft(undefined);
      setFramingStatus('Framing saved');
    } catch {
      setFramingStatus('Could not save framing. Your draft is still here.');
    } finally {
      setSaving(false);
    }
  }

  async function saveHook(source) {
    if (!ready || saving || needsSave || !hook) return;
    setSaving(true);
    setHookStatus(source === null ? 'Restoring original Hook…' : 'Rendering Hook…');
    try {
      const { ok, data } = await send('/pilot/hook', 'PUT', { expectedRevision: project.revision, source });
      if (!ok) {
        setHookStatus(data.error);
        return;
      }
      setStartFrame(data.scenes[0].timelineStart);
      setProject(data);
      setHookStatus(source === null ? 'Original Hook restored' : 'Hook rendered and saved');
    } catch {
      setHookStatus('Could not save the Hook. Your draft is still here.');
    } finally {
      setSaving(false);
    }
  }

  async function saveHookAudio(file) {
    if (!ready || saving || needsSave) return false;
    setSaving(true);
    setHookAudioStatus(file ? 'Saving Hook narration…' : 'Restoring original narration…');
    try {
      const response = await fetch('/pilot/hook-audio', {
        method: file ? 'PUT' : 'DELETE',
        headers: { 'Content-Type': 'audio/wav', 'If-Match': `"${project.revision}"` },
        body: file,
      });
      const data = await response.json();
      if (!response.ok) {
        setHookAudioStatus(data.error);
        return false;
      }
      setStartFrame(data.scenes[0].timelineStart);
      setProject(data);
      setHookAudioStatus(file ? 'Hook narration saved' : 'Original narration restored');
      return true;
    } catch {
      setHookAudioStatus('Could not save Hook narration.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  function selectSubtitle(index) {
    if (saving) return;
    const cue = subtitles[index];
    setCueIndex(index);
    setSubtitleValues({
      text: cue.text, start: (cue.startMs / 1000).toFixed(3), end: (cue.endMs / 1000).toFixed(3),
    });
    setSubtitleValid(true);
    setSubtitleStatus(conflict ? 'Subtitles changed in another tab. Your draft is still here.' :
      subtitleDirty ? 'Unsaved changes' : '');
    const first = Math.ceil(cue.startMs * project.fps / 1000);
    const last = Math.ceil(cue.endMs * project.fps / 1000);
    const retained = project.scenes.find((item) => Math.max(first, item.inFrame) < Math.min(last, item.outFrame));
    if (retained) playback.seek(retained.timelineStart + Math.max(first, retained.inFrame) - retained.inFrame);
  }

  function editSubtitle(values) {
    setSubtitleValues(values);
    const patch = subtitlePatch(values, subtitles, cueIndex, project.sourceDuration);
    setSubtitleValid(Boolean(patch));
    if (!patch) {
      setSubtitleStatus('Enter subtitle text and a valid, non-overlapping time range.');
      return;
    }
    const updated = subtitles.map((cue, index) => index === cueIndex ? patch : cue);
    setSubtitles(updated);
    setSubtitleStatus(JSON.stringify(updated) !== JSON.stringify(project.subtitles) ? 'Unsaved changes' : '');
  }

  async function saveSubtitles(event) {
    event.preventDefault();
    if (!canSaveSubtitles) return;
    setSaving(true);
    try {
      const result = await send('/pilot/subtitles', 'PUT', { expectedRevision: project.revision, subtitles });
      if (!result.ok) {
        setConflict(result.status === 409);
        setSubtitleStatus(result.data.error);
        return;
      }
      setProject({ ...project, ...result.data });
      setConflict(false);
      setSubtitleStatus('Subtitles saved');
    } catch {
      setSubtitleStatus('Could not save subtitles. Your draft is still here.');
    } finally {
      setSaving(false);
    }
  }

  function editTrim(values) {
    setTrimDraft(values);
    setTrimStatus(subtitleDirty || !subtitleValid ? 'Save subtitle edits before trimming.' : '');
  }

  async function saveTrim(event) {
    event.preventDefault();
    if (!canSaveTrim) return;
    setSaving(true);
    try {
      const result = await send('/pilot/trim', 'PUT', {
        expectedRevision: project.revision, sceneIndex: trimIndex, inFrame, outFrame,
      });
      if (!result.ok) {
        setTrimStatus(result.data.error);
        return;
      }
      try {
        applyProject(await loadProject(), trimIndex);
        setTrimStatus('Trim saved');
      } catch {
        setTrimStatus('Trim saved. Reload the editor to open the new revision.');
      }
    } catch {
      setTrimStatus('Could not save the trim. Your draft is still here.');
    } finally {
      setSaving(false);
    }
  }

  async function exportProject() {
    if (!canExport) return;
    setExporting(true);
    setDownloads(null);
    setExportStatus('Exporting saved revision…');
    try {
      const result = await send('/pilot/export', 'POST', { revision: project.revision });
      if (!result.ok) {
        setExportStatus(result.data.error);
        return;
      }
      setDownloads(result.data);
      setExportStatus(`Exported revision ${result.data.revision.slice(0, 8)}`);
    } catch {
      setExportStatus('Could not reach the local exporter.');
    } finally {
      setExporting(false);
    }
  }

  return <>
    <header className="top">
      <div className="brand"><span className="mark" aria-hidden="true">▶</span>Video Studio</div>
      <span id="revision" className="mode">{project?.revision ? `Revision ${project.revision.slice(0, 8)}` : 'Local project'}</span>
    </header>
    <main>
      <div className="project-heading">
        <div>
          <h1>Database Index</h1>
          <p id="project-format" className="metadata">
            {project ? `${project.width} × ${project.height} · ${project.fps} fps` : 'Loading pilot…'}
          </p>
        </div>
        <div className="export-controls">
          <a className="new-video-link" href="/new-video">New video</a>
          <button id="export-video" type="button" disabled={!canExport} onClick={exportProject}
            title={needsSave ? 'Save changes before exporting' : 'Export the saved revision'}>Export MP4</button>
        </div>
      </div>
      <ExportResult status={exportStatus} downloads={downloads} />
      <div className="workspace">
        <Preview project={project} playback={playback} caption={subtitles[currentCue]?.text}
          loading={loading} framing={framing} />
        <Timeline project={project} playback={playback} currentScene={scene} onScene={selectScene}>
          <TrimForm scene={trimScene} values={trimDraft} onChange={editTrim} onSave={saveTrim}
            status={trimStatus} disabled={!ready || saving || framingDirty} canSave={canSaveTrim} />
          <FramingForm scene={trimScene} values={framingValues} onChange={setFramingDraft} onSave={saveFraming}
            status={framingStatus} disabled={!ready || saving} canSave={canSaveFraming}
            reset={() => setFramingDraft(trimScene.keyframes ? null : undefined)}
            discard={framingDirty ? () => { setFramingDraft(undefined); setFramingStatus(''); } : undefined} />
          {trimIndex === 0 && <HookForm hook={hook} status={hookStatus} disabled={!ready || saving || needsSave}
            onChange={(source) => setHook({ ...hook, source })} onSave={saveHook} />}
          {trimIndex === 0 && <HookAudioForm replacement={project.hookAudioReplacement} status={hookAudioStatus}
            disabled={!ready || saving || needsSave} onSave={saveHookAudio} />}
        </Timeline>
        <Captions subtitles={subtitles} scene={scene} currentCue={currentCue} selected={cueIndex}
          onSelect={selectSubtitle} ready={ready}>
          <SubtitleForm values={subtitleValues} onChange={editSubtitle} onSave={saveSubtitles}
            status={subtitleStatus} conflict={conflict} onReload={reloadProject}
            sourceTimes={project?.duration !== project?.sourceDuration} saving={saving} canSave={canSaveSubtitles} />
        </Captions>
      </div>
    </main>
  </>;
}

function DraftPreview() {
  useEffect(() => {
    document.title = 'Video Studio · Draft preview';
  }, []);
  return (
    <main className="draft-review">
      <div className="project-heading">
        <h1>Draft preview</h1>
        <a href="/">Pilot editor</a>
      </div>
      <video aria-label="Draft video" controls playsInline preload="metadata" src="/draft-preview/video">
        <track kind="captions" label="Captions" src="/draft-preview/captions.vtt" />
      </video>
    </main>
  );
}

const pages = { '/draft-preview': DraftPreview, '/new-video': NewVideo, '/draft-capture': DraftCapture,
  '/scene-editor': SceneManager };
const Page = pages[window.location.pathname] ?? Editor;
createRoot(document.getElementById('root')).render(<Page />);
