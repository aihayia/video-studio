import React, { useEffect, useRef, useState } from 'react';

import { getTimelineMajorTickInterval } from './timeline-ruler.mjs';

export function frameTimecode(frame, fps) {
  const seconds = Math.floor(frame / fps);
  return [Math.floor(seconds / 60), seconds % 60, frame % fps]
    .map((value) => String(value).padStart(2, '0')).join(':');
}

export function SceneTimeline({ scenes, titles, fps, ranges, selected, frame, onSeek, onSelect,
  visuals = [], selectedVisual, onSelectVisual }) {
  const viewport = useRef(null);
  const [width, setWidth] = useState(800);
  const [zoom, setZoom] = useState(1);
  const total = ranges.at(-1).end;
  const contentWidth = Math.max(1, width - 120) * zoom;
  const pixelsPerFrame = contentWidth / total;
  const step = Math.max(1, Math.round(getTimelineMajorTickInterval(total / fps, pixelsPerFrame * fps, fps) * fps));
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, index) => index * step);
  const clamp = (value) => Math.max(0, Math.min(total - 1, value));

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);

  function scrub(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    onSeek(clamp(Math.floor((event.clientX - bounds.left) / pixelsPerFrame)));
  }

  return <section className="scene-editor-timeline" aria-label="Project timeline">
    <div className="scene-timeline-toolbar">
      <h2>Project timeline</h2>
      <div className="scene-timeline-transport">
        <button aria-label="Previous frame" disabled={frame === 0} onClick={() => onSeek(frame - 1)}>‹</button>
        <output aria-label="Project timecode">{frameTimecode(frame, fps)}</output>
        <button aria-label="Next frame" disabled={frame === total - 1} onClick={() => onSeek(frame + 1)}>›</button>
      </div>
      <label>Timeline zoom<input aria-label="Timeline zoom" type="range" min="1" max="8" step="0.5"
        value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
    </div>
    <div className="scene-timeline-scroll" ref={viewport}>
      <div className="scene-timeline-content" style={{ width: contentWidth + 120, gridAutoRows: '44px' }}>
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
        <div className="scene-timeline-track-label">Scenes</div>
        <div className="scene-timeline-lane">
          {scenes.map((scene, index) => <button key={scene.id} aria-pressed={selected === index}
            style={{ left: ranges[index].start * pixelsPerFrame, width: scene.durationFrames * pixelsPerFrame }}
            onClick={() => onSelect(index)} aria-label={`Timeline scene ${index + 1}: ${titles[index] || 'Unnamed scene'}`}>
            <strong>{titles[index] || 'Unnamed scene'}</strong>
            <span>{(scene.durationFrames / fps).toFixed(2)} s</span>
          </button>)}
        </div>
        {visuals.map((visual) => {
          const sceneIndex = scenes.findIndex(({ id }) => id === visual.sceneId);
          return <React.Fragment key={visual.id}>
            <div className="scene-timeline-track-label">{visual.engine} · {visual.name}</div>
            <div className="scene-timeline-lane">
              <button aria-label={'Timeline visual ' + visual.name} aria-pressed={selectedVisual === visual.id}
                style={{ left: (ranges[sceneIndex].start + visual.startFrame) * pixelsPerFrame,
                  width: visual.durationFrames * pixelsPerFrame }}
                onClick={() => { onSeek(ranges[sceneIndex].start + visual.startFrame); onSelectVisual(visual.id); }}>
                <strong>{visual.name}</strong>
              </button>
            </div>
          </React.Fragment>;
        })}
        <div className="scene-timeline-playhead" style={{ left: 120 + frame * pixelsPerFrame }} aria-hidden="true" />
      </div>
    </div>
    <footer className="scene-timeline-footer">Frame {frame} / {total - 1} · {fps} fps</footer>
  </section>;
}
