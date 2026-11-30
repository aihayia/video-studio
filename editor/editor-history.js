import { useCallback, useReducer } from 'react';

const empty = { titles: [], visuals: [], tracks: [], references: [], selectedVisual: null };
const sameContent = (a, b) => JSON.stringify([a.titles, a.visuals, a.tracks, a.references]) ===
  JSON.stringify([b.titles, b.visuals, b.tracks, b.references]);
const append = (past, document) => [...past, document].slice(-100);
const fromProject = (project, selectedVisual = null) => ({ titles: project.scenes.map(({ title }) => title),
  visuals: project.visuals || [], tracks: project.tracks, references: project.references || [], selectedVisual });

function finish(state) {
  if (!state.transaction) return state;
  if (sameContent(state.transaction.before, state.present)) return { ...state, transaction: null };
  return { ...state, past: append(state.past, state.transaction.before), future: [], transaction: null };
}

function reducer(state, action) {
  switch (action.type) {
    case 'reset': return { past: [], present: fromProject(action.project), future: [], transaction: null };
    case 'accept': return { ...state, present: fromProject(action.project, state.present.selectedVisual) };
    case 'select': return { ...state, present: { ...state.present, selectedVisual: action.id } };
    case 'begin': {
      if (state.transaction?.kind === action.kind) return state;
      if (state.transaction?.kind === 'gesture') return state;
      const previous = finish(state);
      return { ...previous, transaction: { kind: action.kind, before: previous.present } };
    }
    case 'end': return state.transaction?.kind === action.kind ? finish(state) : state;
    case 'cancel': return state.transaction?.kind === action.kind ?
      { ...state, present: state.transaction.before, transaction: null } : state;
    case 'change': {
      const present = action.update(state.present);
      if (sameContent(present, state.present)) return { ...state, present };
      if (state.transaction) return { ...state, present };
      return { ...state, past: append(state.past, state.present), present, future: [] };
    }
    case 'undo': {
      if (state.transaction?.kind === 'gesture') return state;
      const previous = finish(state);
      if (!previous.past.length) return previous;
      return { ...previous, past: previous.past.slice(0, -1), present: previous.past.at(-1), future: [previous.present, ...previous.future] };
    }
    case 'redo': {
      if (state.transaction?.kind === 'gesture') return state;
      const previous = finish(state);
      if (!previous.future.length) return previous;
      return { ...previous, past: append(previous.past, previous.present), present: previous.future[0], future: previous.future.slice(1) };
    }
    default: return state;
  }
}

export function useEditorHistory() {
  const [state, dispatch] = useReducer(reducer, { past: [], present: empty, future: [], transaction: null });
  const pending = state.transaction && !sameContent(state.transaction.before, state.present);
  const inGesture = state.transaction?.kind === 'gesture';
  const undo = useCallback(() => dispatch({ type: 'undo' }), [dispatch]);
  const redo = useCallback(() => dispatch({ type: 'redo' }), [dispatch]);
  return {
    document: state.present, inGesture,
    canUndo: !inGesture && Boolean(state.past.length || pending),
    canRedo: !inGesture && !pending && Boolean(state.future.length),
    change: (update) => dispatch({ type: 'change', update }),
    select: (id) => dispatch({ type: 'select', id }),
    begin: (kind) => dispatch({ type: 'begin', kind }),
    end: (kind) => dispatch({ type: 'end', kind }),
    cancel: (kind) => dispatch({ type: 'cancel', kind }),
    reset: (project) => dispatch({ type: 'reset', project }),
    accept: (project) => dispatch({ type: 'accept', project }),
    undo, redo,
  };
}
