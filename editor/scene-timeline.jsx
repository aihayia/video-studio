import React, { useEffect, useRef, useState } from 'react';

import { getTimelineMajorTickInterval } from './timeline-ruler.mjs';
import { collectTimelineSnapTargets, snapClipToTargets } from './timeline-snapping.mjs';
import { visibleVisualTrackIds, canDeleteEmptyTrack } from './visual-instances.mjs';
import { visualTemplates } from './visual-gallery.mjs';

const trackHeaderWidth = 170;

function TrackHeader({ name, kind, onRename, track, onUpdate, onOptions, collapsed = false, onToggleCollapse }) {
  return <div className="scene-timeline-track-label" data-track-header={track?.id} data-collapsed={collapsed}><div className="track-label-top">
    {onToggleCollapse && <button className="track-collapse-button" aria-label={name + (collapsed ? ' Expand track' : ' Collapse track')}
      aria-expanded={!collapsed} title={collapsed ? 'Expand track' : 'Collapse track'} onClick={onToggleCollapse}>{collapsed ? '▸' : '▾'}</button>}
    {onRename ?
    <input aria-label={'Track name ' + name} value={name} onChange={(event) => onRename(event.target.value)} /> : <span>{name}</span>}
    <div className="track-controls">{[['◉', 'Visibility', 'visible', track?.visible !== false], ['♧', 'Lock', 'locked', Boolean(track?.locked)], ['S', 'Solo', 'solo', Boolean(track?.solo)]].map(([icon, label, key, active]) =>
      <button key={label} disabled={!onUpdate} aria-label={name + ' ' + label} aria-pressed={active}
        title={!onUpdate ? 'Track controls are not connected yet' : label === 'Visibility' ? (active ? 'Hide track' : 'Show track') : label === 'Lock' ? (active ? 'Unlock track' : 'Lock track') : (active ? 'Stop solo' : 'Solo track')}
        onClick={() => onUpdate({ [key]: !active })}>{icon}</button>)}
      <button disabled={!onOptions} aria-label={name + ' Track options'} title={onOptions ? 'Change track order' : 'More track options are planned'}
        aria-haspopup="dialog" onClick={(event) => onOptions(event.currentTarget)}>⋯</button></div>
  </div><span className="track-kind">{kind}</span></div>;
}

export function frameTimecode(frame, fps) {
  const seconds = Math.floor(frame / fps);
  return [Math.floor(seconds / 60), seconds % 60, frame % fps]
    .map((value) => String(value).padStart(2, '0')).join(':');
}

function VisualClip({ visual, selected, pixelsPerFrame, total, viewport, onSelect, onUpdate, onSeek, onDragPreview,
  onBeginEdit, onEndEdit, onCancelEdit, snapping, getSnapTargets, onSnapGuide, trackLocked, trimming }) {
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const locked = visual.locked || trackLocked;

  function startBounds(original, trim) {
    return { min: trim ? Math.max(0, original.startFrame - original.sourceInFrame) : 0,
      max: Math.min(original.startFrame + original.durationFrames - 1,
        trim ? original.startFrame + (Number.MAX_SAFE_INTEGER - original.sourceInFrame) : Infinity) };
  }

  function sourcePatch(original, mode, patch, trim) {
    return trim && mode === 'start' ? { ...patch, sourceInFrame: original.sourceInFrame + (patch.startFrame - original.startFrame) } : patch;
  }

  function edit(original, mode, delta, trim = trimming) {
    const end = original.startFrame + original.durationFrames;
    if (mode === 'start') {
      const bounds = startBounds(original, trim);
      const startFrame = Math.max(bounds.min, Math.min(bounds.max, original.startFrame + delta));
      return { startFrame, durationFrames: end - startFrame };
    }
    if (mode === 'end') return { startFrame: original.startFrame,
      durationFrames: Math.max(1, Math.min(total - original.startFrame, original.durationFrames + delta)) };
    return { startFrame: Math.max(0, Math.min(total - original.durationFrames, original.startFrame + delta)),
      durationFrames: original.durationFrames };
  }

  function move(event) {
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId) return;
    const pixels = event.clientX - current.x + viewport.current.scrollLeft - current.scroll;
    const delta = pixels / current.pixelsPerFrame;
    current.moved ||= Math.abs(pixels) >= 2 || Math.abs(event.clientY - current.y) > 2;
    if (current.moved) suppressClick.current = true;
    const bounds = startBounds(current.original, current.trimming);
    const targets = current.mode === 'start' && current.trimming
      ? current.targets.filter(({ frame }) => frame >= bounds.min && frame <= bounds.max) : current.targets;
    const resolved = snapClipToTargets(edit(current.original, current.mode, delta, current.trimming), current.mode,
      current.moved && current.snapping && !event.altKey ? targets : [], current.pixelsPerFrame, total);
    const patch = sourcePatch(current.original, current.mode, resolved.patch, current.trimming);
    if (current.mode === 'move') {
      const lane = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-visual-track]');
      current.targetTrackId = lane && viewport.current.contains(lane) && lane.dataset.trackLocked !== 'true' ? lane.dataset.visualTrack : null;
      onDragPreview(current.targetTrackId ? { trackId: current.targetTrackId,
        originTrackId: current.original.trackId, name: visual.name, ...patch } : null);
    }
    onSnapGuide(current.mode !== 'move' || current.targetTrackId ? resolved.target : null);
    onUpdate(visual.id, patch);
    return patch;
  }

  function cancel() {
    const current = gesture.current;
    if (!current) return;
    gesture.current = null;
    suppressClick.current = true;
    onDragPreview(null);
    onSnapGuide(null);
    onUpdate(visual.id, { startFrame: current.original.startFrame, durationFrames: current.original.durationFrames,
      sourceInFrame: current.original.sourceInFrame });
    onCancelEdit();
  }

  function keyEdit(event, mode) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); return; }
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    if (!locked) onUpdate(visual.id, sourcePatch(visual, mode,
      edit(visual, mode, (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 10 : 1)), trimming));
  }

  return <div role="button" tabIndex={0} aria-label={'Timeline visual ' + visual.name} aria-pressed={selected}
    className="timeline-visual-clip" data-locked={locked}
    style={{ left: visual.startFrame * pixelsPerFrame, width: visual.durationFrames * pixelsPerFrame }}
    onClick={() => {
      if (suppressClick.current) { suppressClick.current = false; return; }
      onSeek(visual.startFrame); onSelect(visual.id);
    }} onKeyDown={(event) => {
      keyEdit(event, 'move');
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSeek(visual.startFrame); onSelect(visual.id); }
    }} onPointerDown={(event) => {
      if (event.button !== 0 || locked) return;
      event.preventDefault();
      const handle = event.target.closest('[data-clip-edge]');
      const mode = handle?.dataset.clipEdge || 'move';
      (handle || event.currentTarget).focus();
      suppressClick.current = mode !== 'move';
      onBeginEdit();
      onSnapGuide(null);
      gesture.current = { original: { ...visual }, mode, x: event.clientX, y: event.clientY, targetTrackId: visual.trackId,
        scroll: viewport.current.scrollLeft, pixelsPerFrame, pointerId: event.pointerId, moved: false,
        snapping, trimming, targets: getSnapTargets() };
      event.currentTarget.setPointerCapture(event.pointerId);
      onSelect(visual.id, false);
    }} onPointerMove={move} onPointerUp={(event) => {
      if (!gesture.current || event.pointerId !== gesture.current.pointerId) return;
      const current = gesture.current;
      const patch = move(event);
      if (current.mode === 'move' && !current.targetTrackId) { cancel(); return; }
      gesture.current = null;
      onDragPreview(null);
      onSnapGuide(null);
      if (current.mode === 'move' && current.targetTrackId !== current.original.trackId) {
        event.preventDefault();
        onUpdate(visual.id, { ...patch, trackId: current.targetTrackId });
      }
      onEndEdit();
      event.currentTarget.releasePointerCapture(event.pointerId);
    }} onPointerCancel={cancel} onLostPointerCapture={cancel}>
    {['start', 'end'].map((mode) => <span key={mode} data-clip-edge={mode} role="slider"
      tabIndex={locked ? -1 : 0} aria-disabled={locked}
      aria-label={(mode === 'start' ? 'Start' : 'End') + ' of ' + visual.name}
      aria-valuemin={mode === 'start' ? startBounds(visual, trimming).min : visual.startFrame + 1}
      aria-valuemax={mode === 'start' ? startBounds(visual, trimming).max : total}
      aria-valuenow={mode === 'start' ? visual.startFrame : visual.startFrame + visual.durationFrames}
      title={'Drag to ' + (trimming ? 'trim ' : 'stretch ') + mode + ' · Arrow keys: 1 frame · Shift: 10 frames'}
      onClick={(event) => event.stopPropagation()} onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); return; }
        keyEdit(event, mode);
      }} />)}
    <strong>{visual.name}</strong><span className="clip-summary">{visual.engine} · {visual.durationFrames} frames</span>
  </div>;
}

export function SceneTimeline({ scenes, titles, fps, ranges, selected, frame, onSeek, onSelect,
  visuals = [], tracks = [], onAddTrack, onAddTemplate, onRenameTrack, onUpdateTrack, onMoveTrack, onDeleteTrack, selectedVisual, onSelectVisual, onUpdateVisual,
  canSplit = false, onSplit, canDelete = false, onDelete, canDuplicate = false, onDuplicate,
  onBeginEdit, onEndEdit, onCancelEdit, disabled = false }) {
  const viewport = useRef(null);
  const [width, setWidth] = useState(800);
  const [zoom, setZoom] = useState(1);
  const [collapsedTracks, setCollapsedTracks] = useState(() => new Set());
  const [dropPreview, setDropPreview] = useState(null);
  const [galleryDrop, setGalleryDrop] = useState(null);
  const [snapping, setSnapping] = useState(false);
  const [edgeMode, setEdgeMode] = useState('stretch');
  const [snapGuide, setSnapGuide] = useState(null);
  const [trackMenu, setTrackMenu] = useState(null);
  const trackMenuRef = useRef(null);
  const menuIndex = tracks.findIndex((track) => track.id === trackMenu?.trackId);
  const total = ranges.at(-1).end;
  const visibleTracks = visibleVisualTrackIds(tracks);
  const contentWidth = Math.max(1, width - trackHeaderWidth) * zoom;
  const pixelsPerFrame = contentWidth / total;
  const step = Math.max(1, Math.round(getTimelineMajorTickInterval(total / fps, pixelsPerFrame * fps, fps) * fps));
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, index) => index * step);
  const clamp = (value) => Math.max(0, Math.min(total - 1, value));

  const galleryFrame = (event) => clamp(Math.round((event.clientX - event.currentTarget.getBoundingClientRect().left) / pixelsPerFrame));
  const acceptsGallery = (event, track) => !disabled && !track.locked && Boolean(onAddTemplate) &&
    event.dataTransfer.types.includes('application/x-studio-template');

  useEffect(() => {
    const clear = () => setGalleryDrop(null);
    document.addEventListener('dragend', clear);
    document.addEventListener('drop', clear);
    return () => { document.removeEventListener('dragend', clear); document.removeEventListener('drop', clear); };
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!trackMenu) return;
    if (!tracks.some((track) => track.id === trackMenu.trackId)) { setTrackMenu(null); return; }
    (trackMenuRef.current?.querySelector('[data-track-move]:not(:disabled)') ||
      trackMenuRef.current?.querySelector('[aria-label="Close track options"]'))?.focus();
    const outside = (event) => {
      if (!trackMenuRef.current?.contains(event.target) && !trackMenu.trigger.contains(event.target)) setTrackMenu(null);
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation(); setTrackMenu(null);
      if (trackMenu.trigger.isConnected) trackMenu.trigger.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape, true); };
  }, [trackMenu, tracks]);

  function openTrackMenu(trackId, trigger) {
    if (trackMenu?.trackId === trackId) { setTrackMenu(null); return; }
    const bounds = trigger.getBoundingClientRect();
    setTrackMenu({ trackId, trigger, left: Math.max(8, Math.min(bounds.left, window.innerWidth - 228)),
      top: Math.max(8, Math.min(bounds.bottom + 4, window.innerHeight - 190)) });
  }
  function closeTrackMenu(fallbackTrackId) {
    const trigger = trackMenu?.trigger;
    setTrackMenu(null);
    requestAnimationFrame(() => {
      const target = trigger?.isConnected ? trigger : typeof fallbackTrackId === 'string'
        ? viewport.current?.querySelector('[data-track-header="' + CSS.escape(fallbackTrackId) + '"] [aria-haspopup="dialog"]') : null;
      target?.focus({ preventScroll: true });
    });
  }

  function scrub(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    onSeek(clamp(Math.floor((event.clientX - bounds.left) / pixelsPerFrame)));
  }

  return <section className="scene-editor-timeline" aria-label="Project timeline" inert={disabled}>
    {trackMenu && menuIndex >= 0 && <div ref={trackMenuRef} className="timeline-track-menu" role="dialog"
      aria-label={'Track options for ' + tracks[menuIndex].name} style={{ left: trackMenu.left, top: trackMenu.top }}>
      <div className="panel-heading"><strong>Track options</strong><button aria-label="Close track options" onClick={closeTrackMenu}>×</button></div>
      <button data-track-move="up" disabled={menuIndex === tracks.length - 1}
        onClick={() => { onMoveTrack(trackMenu.trackId, 'up'); closeTrackMenu(); }}>Move track up</button>
      <button data-track-move="down" disabled={menuIndex === 0}
        onClick={() => { onMoveTrack(trackMenu.trackId, 'down'); closeTrackMenu(); }}>Move track down</button>
      <button disabled={!onDeleteTrack || !canDeleteEmptyTrack(tracks, visuals, trackMenu.trackId)}
        title={tracks.length === 1 ? 'Keep at least one visual track' : tracks[menuIndex].locked ? 'Unlock the track before deleting it'
          : visuals.some((visual) => visual.trackId === trackMenu.trackId) ? 'Move or delete its clips before deleting the track' : 'Delete only this empty visual track'}
        onClick={() => {
          const fallback = tracks[menuIndex + 1] || tracks[menuIndex - 1];
          onDeleteTrack(trackMenu.trackId); closeTrackMenu(fallback?.id);
        }}>Delete empty track</button>
    </div>}
    <div className="scene-timeline-toolbar">
      <h2>Global timeline</h2>
      <div className="timeline-edit-tools"><button onClick={onAddTrack}>+ Track</button>
        <button disabled={!canSplit} onClick={onSplit} title={canSplit ? 'Split selected visual at the playhead' : 'Place the playhead strictly inside an unlocked visual clip'}>Split</button>
        <button disabled={!canDuplicate} onClick={onDuplicate} title="Copy the selected unlocked visual onto a new track">Duplicate</button>
        <button disabled={!canDelete} onClick={onDelete} title="Delete only the selected unlocked visual clip">Delete</button>
        <button aria-pressed={snapping} onClick={() => { setSnapping(!snapping); setSnapGuide(null); }} title="Snap to scene boundaries, other clips and playhead · Hold Alt to bypass">Snap</button>
        <label>Edges <select aria-label="Clip edge mode" value={edgeMode} onChange={(event) => setEdgeMode(event.target.value)}>
          <option value="stretch">Stretch</option><option value="trim">Trim source</option></select></label>
        {['+ Visual', '+ Audio', 'Ripple', 'Loop Region'].map((name) =>
        <button key={name} disabled title="Planned — timeline editing integration follows the layout">{name}</button>)}</div>
      <label>Timeline zoom<input aria-label="Timeline zoom" type="range" min="1" max="8" step="0.5"
        value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
      <button onClick={() => setZoom(1)}>Fit timeline</button>
    </div>
    <div className="scene-timeline-scroll" ref={viewport}>
      <div className="scene-timeline-content" style={{ width: contentWidth + trackHeaderWidth, gridTemplateColumns: trackHeaderWidth + 'px 1fr', gridAutoRows: '44px',
        gridTemplateRows: ['44px', '44px', ...tracks.toReversed().map((track) => collapsedTracks.has(track.id) ? '28px' : '44px'), ...Array(4).fill('44px')].join(' ') }}>
        <div className="scene-timeline-track-label">Time</div>
        <div className="scene-time-ruler" role="slider" tabIndex={0} aria-label="Project playhead"
          aria-valuemin={0} aria-valuemax={total - 1} aria-valuenow={frame}
          aria-valuetext={frameTimecode(frame, fps)}
          onKeyDown={(event) => {
            const keys = { ArrowLeft: frame - 1, ArrowRight: frame + 1, Home: 0, End: total - 1 };
            if (event.key in keys) { event.preventDefault(); onSeek(clamp(keys[event.key])); }
          }}
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); scrub(event); }}
          onPointerMove={(event) => { if (event.buttons === 1) scrub(event); }}>
          {ticks.map((tick) => <span key={tick} className="scene-time-tick" style={{ left: tick * pixelsPerFrame }}>
            {frameTimecode(tick, fps)}
          </span>)}
        </div>
        <div className="scene-timeline-track-label">Scenes <span className="track-kind">SCRIPT RANGES</span></div>
        <div className="scene-timeline-lane">
          {scenes.map((scene, index) => <button key={scene.id} aria-pressed={selected === index}
            style={{ left: ranges[index].start * pixelsPerFrame, width: scene.durationFrames * pixelsPerFrame }}
            onClick={() => onSelect(index)} aria-label={`Timeline scene ${index + 1}: ${titles[index] || 'Unnamed scene'}`}>
            <strong>{titles[index] || 'Unnamed scene'}</strong>
            <span>{(scene.durationFrames / fps).toFixed(2)} s</span>
          </button>)}
        </div>
        {tracks.toReversed().map((track) => <React.Fragment key={track.id}>
            <TrackHeader name={track.name} kind="VISUAL TRACK" track={track} onRename={(name) => onRenameTrack(track.id, name)}
              collapsed={collapsedTracks.has(track.id)} onToggleCollapse={() => setCollapsedTracks((previous) => {
                const next = new Set(previous);
                if (next.has(track.id)) next.delete(track.id); else next.add(track.id);
                return next;
              })}
              onUpdate={(patch) => onUpdateTrack(track.id, patch)} onOptions={(trigger) => openTrackMenu(track.id, trigger)} />
            <div className="scene-timeline-lane" aria-label={'Visual track ' + track.name}
              data-collapsed={collapsedTracks.has(track.id)}
              data-visual-track={track.id} data-drop-target={dropPreview?.trackId === track.id || galleryDrop?.trackId === track.id}
              onDragOver={(event) => {
                if (!acceptsGallery(event, track)) { event.dataTransfer.dropEffect = 'none'; setGalleryDrop(null); return; }
                event.preventDefault(); event.dataTransfer.dropEffect = 'copy';
                setGalleryDrop({ trackId: track.id, startFrame: galleryFrame(event) });
              }} onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setGalleryDrop(null);
              }} onDrop={(event) => {
                setGalleryDrop(null);
                if (!acceptsGallery(event, track)) return;
                event.preventDefault(); event.stopPropagation();
                const template = visualTemplates.find(({ id }) => id === event.dataTransfer.getData('application/x-studio-template'));
                if (template) onAddTemplate(template, { trackId: track.id, startFrame: galleryFrame(event) });
              }}
              data-track-locked={Boolean(track.locked)} data-preview-hidden={!visibleTracks.has(track.id)}>
              {visuals.filter((visual) => visual.trackId === track.id).map((visual) =>
                <VisualClip key={visual.id} visual={visual} selected={selectedVisual === visual.id}
                  pixelsPerFrame={pixelsPerFrame} total={total} viewport={viewport}
                  trackLocked={Boolean(track.locked)} trimming={edgeMode === 'trim'}
                  onBeginEdit={onBeginEdit} onEndEdit={onEndEdit} onCancelEdit={onCancelEdit}
                  snapping={snapping} onSnapGuide={setSnapGuide}
                  getSnapTargets={() => collectTimelineSnapTargets({ visuals, ranges, playhead: frame, total, excludeId: visual.id })}
                  onSelect={onSelectVisual} onSeek={onSeek} onUpdate={onUpdateVisual} onDragPreview={setDropPreview} />)}
              {dropPreview?.trackId === track.id && dropPreview.originTrackId !== track.id &&
                <div className="timeline-drop-preview" aria-hidden="true" style={{ left: dropPreview.startFrame * pixelsPerFrame,
                  width: dropPreview.durationFrames * pixelsPerFrame }}>{dropPreview.name}</div>}
              {galleryDrop?.trackId === track.id && <div className="timeline-gallery-placement" aria-label="Gallery placement"
                style={{ left: galleryDrop.startFrame * pixelsPerFrame }}><span>Add visual · {frameTimecode(galleryDrop.startFrame, fps)}</span></div>}
              {!visuals.some((visual) => visual.trackId === track.id) && <span className="empty-timeline-lane">Drop a Gallery visual here</span>}
            </div>
          </React.Fragment>)}
        {['Voiceover', 'Music', 'Sound FX', 'Ambient'].map((name) => <React.Fragment key={name}>
          <TrackHeader name={'♫ ' + name} kind="AUDIO TRACK" />
          <div className="scene-timeline-lane empty-timeline-lane" aria-label={name + ' track'}>No clips · Audio integration planned</div>
        </React.Fragment>)}
        <div className="scene-timeline-playhead" style={{ left: trackHeaderWidth + frame * pixelsPerFrame }} aria-hidden="true" />
        {snapGuide && <div className="timeline-snap-guide" style={{ left: trackHeaderWidth + snapGuide.frame * pixelsPerFrame }}>
          <span aria-label="Snap target">{{ playhead: 'Playhead', 'clip-edge': 'Clip edge', scene: 'Scene boundary', project: 'Project boundary' }[snapGuide.type]} · {frameTimecode(snapGuide.frame, fps)}</span>
        </div>}
      </div>
    </div>
    <footer className="scene-timeline-footer">Frame {frame} / {total - 1} · {fps} fps</footer>
  </section>;
}
