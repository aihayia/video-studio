import React, { useEffect, useState } from 'react';

export const defaultDraftAi = { provider: 'openai', model: '' };

export function DraftAiPicker({ value, onChange, disabled }) {
  const [catalog, setCatalog] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const { provider, model } = value;
  const current = catalog?.provider === provider && catalog.attempt === attempt ? catalog : null;
  const models = current?.models ?? [];

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/ai-models?provider=${provider}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'Model list unavailable.');
        if (!controller.signal.aborted) setCatalog({ provider, attempt, models: body });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setCatalog({ provider, attempt, error: error.message });
      });
    return () => controller.abort();
  }, [provider, attempt]);

  return <>
    <div className="intake-fields">
      <label>AI provider<select value={provider} disabled={disabled}
        onChange={(event) => onChange({ provider: event.target.value, model: '' })}>
        <option value="openai">OpenAI API</option>
        <option value="gemini">Gemini via Antigravity</option>
      </select></label>
      <label>Model<select id="draft-ai-model" aria-label="AI model" value={model} disabled={disabled || (!current && provider === 'gemini')}
        onChange={(event) => onChange({ provider, model: event.target.value })}>
        <option value="" disabled={provider === 'gemini'}>{provider === 'openai' ? 'Server default' : 'Choose a model'}</option>
        {model && !models.some(({ id }) => id === model) &&
          <option value={model} disabled>{model}{current ? ' (unavailable)' : ''}</option>}
        {models.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select></label>
    </div>
    {provider === 'gemini' && <>
      {!current && <p role="status">Loading Gemini models…</p>}
      {current?.error && <p role="alert">{current.error}</p>}
      {current?.models?.length === 0 && <p>No Gemini models are available for this Antigravity account.</p>}
      <button type="button" disabled={disabled || !current} onClick={() => setAttempt((count) => count + 1)}>
        Refresh models
      </button>
    </>}
  </>;
}
