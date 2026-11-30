import React, { useEffect, useState } from 'react';
import { SceneVisuals } from './scene-visuals.jsx';
import { SceneCaptions } from './scene-captions.jsx';
import { defaultDraftAi, DraftAiPicker } from './draft-ai-picker.jsx';
import { draftExportIssues } from './draft-export-state.mjs';

const endpoint = '/api/video-drafts';
const sceneDirections = [
  ['background', 'Background'], ['manim', 'Manim'], ['web', 'Live web'],
];

async function request(path, body) {
  const response = await fetch(endpoint + path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Video draft unavailable.');
  return result;
}

function SceneForm({ scene, index, busy, aiPending, canNarrate, onSave, onRegenerate, onNarrate }) {
  return (
    <form className="intake-panel" onSubmit={(event) => {
      event.preventDefault();
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      onSave({ ...fields, index, seconds: Number(fields.seconds) });
    }}>
      <fieldset disabled={busy}>
        <legend>Scene {index + 1}</legend>
        <blockquote>{scene.narration}</blockquote>
        <div className="intake-fields">
          <label>Goal<input name="goal" defaultValue={scene.goal} required maxLength={2000} /></label>
          <label>Estimated seconds<input name="seconds" type="number" min="0.01" max="600"
            step="any" defaultValue={scene.seconds} required /></label>
        </div>
        {sceneDirections.map(([name, label]) => (
          <label key={name}>{label}<textarea name={name} defaultValue={scene[name]} rows={2} maxLength={3000} /></label>
        ))}
        <div className="intake-actions">
          <button>Save scene {index + 1}</button>
          <button type="button" disabled={aiPending} onClick={onRegenerate}>Regenerate scene {index + 1}</button>
        </div>
        {scene.take ? (
          <div className="scene-narration">
            <p>Narration {scene.take.seconds.toFixed(2)} s
              {scene.take.seconds > scene.seconds && ` · ${(scene.take.seconds - scene.seconds).toFixed(2)} s over estimate`}
            </p>
            <audio controls preload="metadata" src={scene.take.url} aria-label={`Scene ${index + 1} narration`} />
            <a href={scene.take.url} download={scene.take.filename}>Download WAV</a>
          </div>
        ) : <button className="scene-narration" type="button" disabled={!canNarrate} onClick={onNarrate}>
          Generate narration for scene {index + 1}
        </button>}
      </fieldset>
    </form>
  );
}

export function NewVideo() {
  const [id, setId] = useState(() => new URLSearchParams(window.location.search).get('draft'));
  const [draft, setDraft] = useState(null);
  const [direction, setDirection] = useState('');
  const [script, setScript] = useState('');
  const [ai, setAi] = useState(defaultDraftAi);
  const [busy, setBusy] = useState(Boolean(id));
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [voices, setVoices] = useState([]);
  const canPlanNarration = Boolean(draft?.scenes.length);

  useEffect(() => {
    if (!canPlanNarration) return;
    const controller = new AbortController();
    fetch('/api/narration-voices', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Narration voices unavailable.');
        return response.json();
      })
      .then(setVoices)
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [canPlanNarration]);

  useEffect(() => {
    document.title = 'Video Studio · New video';
    if (!id) return;
    let current = true;
    request('/' + encodeURIComponent(id)).then((saved) => {
      if (!current) return;
      setDraft(saved);
      setDirection(saved.direction);
      setScript(saved.script);
      setAi(saved.ai ?? defaultDraftAi);
    }).catch((failure) => {
      if (current) setError(failure.message);
    }).finally(() => {
      if (current) setBusy(false);
    });
    return () => { current = false; };
  }, [id]);

  async function perform(action, body, progress, complete) {
    setBusy(true);
    setError('');
    setStatus(progress);
    try {
      const saved = await request(draft ? `/${draft.id}/${action}` : '',
        draft ? { ...body, revision: draft.revision } : body);
      setDraft(saved);
      if (!draft) {
        window.history.replaceState(null, '', `/new-video?draft=${saved.id}`);
      }
      if (!draft || action === 'research') setDirection(saved.direction);
      if (!draft || action === 'script' || action === 'approve') setScript(saved.script);
      if (!draft || action === 'ai-settings') setAi(saved.ai ?? defaultDraftAi);
      setStatus(complete);
    } catch (failure) {
      setStatus('');
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function start(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    perform(null, { ...fields, duration: Number(fields.duration), ai }, 'Creating draft…', 'Draft created.');
  }

  async function generateMissing() {
    setBusy(true);
    setError('');
    const failed = [];
    let current = draft;
    for (const [index, scene] of draft.scenes.entries()) {
      if (scene.take) continue;
      setStatus(`Generating narration for scene ${index + 1}…`);
      try {
        current = await request(`/${current.id}/narrate`, { revision: current.revision, index });
        setDraft(current);
      } catch (failure) {
        failed.push(`Scene ${index + 1}: ${failure.message}`);
      }
    }
    setStatus(failed.length ? '' : 'Scene narration ready.');
    setError(failed.join(' '));
    setBusy(false);
  }

  async function openEditor() {
    setBusy(true);
    setError('');
    try {
      const project = await request('/' + draft.id + '/open-editor', {});
      window.location.assign('/scene-editor?project=' + encodeURIComponent(project.id));
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  const approved = draft?.approvedScript != null && script === draft.approvedScript;
  const savedAi = draft?.ai ?? defaultDraftAi;
  const aiPending = ai.provider !== savedAi.provider || ai.model !== savedAi.model;
  const aiValid = ai.provider === 'codex' || Boolean(ai.model);
  const canNarrate = approved && Boolean(voices.find(({ id }) => id === draft?.voice)?.available);
  const exportIssues = draft ? draftExportIssues(draft) : [];
  return (
    <main className="video-intake">
      <div className="project-heading">
        <h1>{draft ? 'Video draft' : 'New video'}</h1>
        <nav>{(draft || id) && <a href="/new-video">New video</a>} <a href="/">Pilot editor</a></nav>
      </div>
      <div className="intake-feedback">
        {error && <p role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
      </div>
      {!draft && !id && <form className="intake-panel" onSubmit={start}>
        <fieldset disabled={busy}>
          <legend>Source content</legend>
          <div className="intake-fields">
            <label>Content type<select name="inputType">
              <option value="topic">Topic</option><option value="article">Article</option><option value="script">Existing script</option>
            </select></label>
            <label>Video type<select name="preset">
              <option value="explainer">Programming explainer</option>
              <option value="animated">Animated concept</option>
              <option value="walkthrough">Code walkthrough</option>
            </select></label>
            <label>Audience<input name="audience" defaultValue="Beginners" maxLength={200} required /></label>
            <label>Language<input name="language" defaultValue="English" maxLength={100} required /></label>
            <label>Target duration (seconds)<input name="duration" type="number" min="1" max="600" defaultValue="60" required /></label>
          </div>
          <label>Your content<textarea name="content" rows={9} required maxLength={24000} /></label>
          <DraftAiPicker value={ai} onChange={setAi} disabled={busy} />
          <div className="intake-actions ai-picker-actions"><button disabled={!aiValid}>Create draft</button></div>
        </fieldset>
      </form>}
      {draft && <>
        <details className="intake-panel"><summary>Source content</summary><blockquote>{draft.content}</blockquote></details>
        <section className="intake-panel">
          <h2>AI generation</h2>
          <DraftAiPicker value={ai} onChange={setAi} disabled={busy} />
          <div className="intake-actions ai-picker-actions">
            <button disabled={busy || !aiPending || !aiValid}
              onClick={() => perform('ai-settings', { ai }, 'Saving AI choice…', 'AI choice saved.')}>Save AI choice</button>
            {aiPending && <button disabled={busy} onClick={() => setAi(savedAi)}>Cancel change</button>}
          </div>
        </section>
        <section className="intake-panel">
          <h2>Research and direction</h2>
          <label>Video direction<textarea value={direction} onChange={(event) => setDirection(event.target.value)}
            rows={5} maxLength={16000} disabled={busy} /></label>
          {draft.sources.length > 0 && <ul>{draft.sources.map(({ url, title }) => (
            <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a></li>
          ))}</ul>}
          <button disabled={busy || aiPending} onClick={() => perform('research', {}, 'Researching…', 'Research ready.')}>Research and suggest direction</button>
        </section>
        <section className="intake-panel">
          <h2>Narration</h2>
          <label>Video script<textarea value={script} onChange={(event) => setScript(event.target.value)}
            rows={9} maxLength={24000} disabled={busy} /></label>
          <div className="intake-actions">
            <button disabled={busy || aiPending || approved} onClick={() => perform('script', { direction }, 'Writing script…', 'Script ready for review.')}>Generate script</button>
            <button disabled={busy || !script.trim() || (approved && direction === draft.direction)}
              onClick={() => perform('approve', { script, direction }, 'Saving script…', 'Script approved.')}>Approve script</button>
          </div>
        </section>
        <section className="intake-panel">
          <h2>Scene plan</h2>
          <p>The Editor opens these scenes with empty visual lists. Draft sources and previews are kept as references.</p>
          <div className="intake-actions">
          <button disabled={busy || aiPending || !approved || Boolean(draft.scenes.length)}
            onClick={() => perform('scenes', {}, 'Planning scenes…', 'Scene plan ready.')}>Generate scenes</button>
          <button disabled={busy || !approved || !draft.scenes.length} onClick={openEditor}>Open Editor</button>
          </div>
        </section>
        {canPlanNarration && <section className="intake-panel">
          <h2>Scene narration</h2>
          <label>Narration voice<select id="narration-voice" value={draft.voice ?? ''} disabled={busy || !approved || !voices.length}
            onChange={(event) => perform('voice', { voice: event.target.value }, 'Saving voice…', 'Narration voice saved.')}>
            <option value="" disabled>Choose a voice</option>
            {voices.map(({ id, label, language, available }) => (
              <option key={id} value={id} disabled={!available}>{language} · {label}{available ? '' : ' (unavailable)'}</option>
            ))}
          </select></label>
          {voices.filter(({ available }) => !available).map(({ id, label, reason }) => (
            <p key={id}>{label} · {reason}</p>
          ))}
          {draft.voice && draft.scenes.some(({ take }) => take) && <p>Changing voice clears this scene plan’s current takes.</p>}
          <button disabled={busy || !canNarrate || draft.scenes.every(({ take }) => take)}
            onClick={generateMissing}>Generate missing narration</button>
        </section>}
        {draft.scenes.map(({ take, visuals, preview, captions, ...scene }, index) => <React.Fragment key={scene.id}>
          <SceneForm key={JSON.stringify(scene)} scene={{ ...scene, take }}
          canNarrate={canNarrate} aiPending={aiPending}
          index={index} busy={busy || !approved} onSave={(fields) =>
            perform('scene', fields, 'Saving scene…', `Scene ${index + 1} saved.`)}
          onRegenerate={() => perform('regenerate-scene', { index }, 'Planning scene…', `Scene ${index + 1} updated.`)}
          onNarrate={() => perform('narrate', { index }, 'Generating narration…', `Scene ${index + 1} narration ready.`)} />
          <SceneVisuals scene={{ ...scene, take, visuals, preview }} index={index}
            busy={busy || !approved} aiPending={aiPending}
            onGenerate={() => perform('visuals', { index }, 'Generating visual source…', 'Visual source ready for review.')}
            onSave={(sources) => perform('save-visuals', { index, sources }, 'Saving visual source…', 'Visual source saved.')}
            onRender={() => perform('render-visuals', { index }, 'Rendering scene preview…', 'Scene preview ready.')} />
          <SceneCaptions scene={{ ...scene, take, captions }} index={index} busy={busy || !approved}
            onSave={(cues) => perform('captions', { index, cues }, 'Saving captions…', `Scene ${index + 1} captions saved.`)} />
        </React.Fragment>)}
        <section className="intake-panel">
          <h2>Draft export</h2>
          {exportIssues.length > 0 && <ul>{exportIssues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
          <button disabled={busy || !approved || Boolean(exportIssues.length)}
            onClick={() => perform('export', {}, 'Exporting draft…', 'Draft MP4 ready.')}>Export draft MP4</button>
          {draft.export && <div className="draft-export-result">
            <p>{draft.export.revision === draft.revision ? 'Saved revision' : 'Earlier export'} · {draft.export.revision.slice(0, 8)}</p>
            <video key={draft.export.id} aria-label="Exported draft video" controls playsInline
              preload="metadata" src={draft.export.url}>
              {draft.export.captionsUrl && <track kind="captions" label="Captions" src={draft.export.captionsUrl} />}
            </video>
            <a href={draft.export.url} download="video-draft.mp4">Download draft MP4</a>
            {draft.export.captionsUrl && <a href={draft.export.captionsUrl} download="captions.vtt">Download captions</a>}
          </div>}
        </section>
      </>}
    </main>
  );
}
