import React, { useState } from 'react';

import { captionIssue, sceneDurationMs } from './draft-export-state.mjs';

function textBreak(text) {
  const separators = [...text.matchAll(/\S\s+(?=\S)/gu)];
  if (!separators.length) return -1;
  const middle = text.length / 2;
  const points = separators.map((match) => match.index + match[0].length);
  return points.reduce((closest, point) =>
    Math.abs(point - middle) < Math.abs(closest - middle) ? point : closest);
}

export function SceneCaptions({ scene, index, busy, onSave }) {
  const saved = scene.captions ?? [];
  const revision = JSON.stringify(saved);
  const [edit, setEdit] = useState(null);
  const cues = edit?.revision === revision ? edit.cues : saved;
  const duration = sceneDurationMs(scene);
  const issue = captionIssue(scene, cues);
  const change = (next) => setEdit({ revision, cues: next });
  const dirty = JSON.stringify(cues) !== revision;
  const nextStart = Number(cues.at(-1)?.end_ms ?? 0);

  function useNarration() {
    const narrationEnd = scene.take ? Math.floor(scene.take.seconds * 1000) : duration;
    change([{ start_ms: 0, end_ms: Math.max(1, Math.min(duration, narrationEnd)), text: scene.narration }]);
  }

  function split(cue, ordinal, point) {
    const middle = Math.floor((cue.start_ms + cue.end_ms) / 2);
    change(cues.toSpliced(ordinal, 1,
      { ...cue, end_ms: middle, text: cue.text.slice(0, point).trimEnd() },
      { ...cue, start_ms: middle, text: cue.text.slice(point).trimStart() }));
  }

  return <details className="intake-panel">
    <summary>Scene {index + 1} captions</summary>
    <p>Times are relative to this scene, up to {duration} ms.</p>
    <fieldset disabled={busy}>
      {cues.map((cue, ordinal) => {
        const point = textBreak(cue.text);
        const canSplit = point > 0 && Number.isInteger(cue.start_ms) && Number.isInteger(cue.end_ms) &&
          cue.end_ms - cue.start_ms >= 2;
        function update(field, value) {
          change(cues.with(ordinal, { ...cue, [field]: value }));
        }
        return <fieldset className="caption-cue" key={ordinal}>
          <legend>Cue {ordinal + 1}</legend>
          <label>Caption text<textarea rows={2} value={cue.text}
            onChange={(event) => update('text', event.target.value)} /></label>
          <div className="intake-fields">
            {[['start_ms', 'Start (ms)'], ['end_ms', 'End (ms)']].map(([field, label]) => (
              <label key={field}>{label}<input type="number" min="0" max={duration} step="1" value={cue[field]}
                onChange={(event) => update(field, event.target.value === '' ? '' : Number(event.target.value))} /></label>
            ))}
          </div>
          <div className="intake-actions">
            <button type="button" disabled={!canSplit} onClick={() => split(cue, ordinal, point)}>Split cue</button>
            <button type="button" onClick={() => change(cues.toSpliced(ordinal, 1))}>Remove cue</button>
          </div>
        </fieldset>;
      })}
      {issue && <p role="status">{issue}</p>}
      <div className="intake-actions">
        {!cues.length && <button type="button" onClick={useNarration}>Start from narration</button>}
        <button type="button" disabled={nextStart >= duration}
          onClick={() => change([...cues, { start_ms: nextStart, end_ms: Math.min(nextStart + 1000, duration), text: '' }])}>
          Add cue
        </button>
        <button type="button" disabled={!dirty || Boolean(issue)} onClick={() => onSave(cues)}>Save captions</button>
      </div>
    </fieldset>
  </details>;
}
