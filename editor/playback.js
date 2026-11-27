import { useEffect, useEffectEvent, useRef, useState } from 'react';

export function clock(seconds) {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainder = String(Math.floor(seconds % 60)).padStart(2, '0');
  return `${minutes}:${remainder}`;
}

export function sceneAt(project, frame) {
  return project?.scenes.find(({ timelineEnd }) => frame < timelineEnd);
}

export function sourceFrame(project, frame) {
  const scene = sceneAt(project, frame);
  return scene ? scene.inFrame + frame - scene.timelineStart : 0;
}

export function usePlayback(project, startFrame) {
  const video = useRef(null);
  const [frame, setFrame] = useState(0);
  const [metadataReady, setMetadataReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const ready = Boolean(project?.available && metadataReady && !error);

  function seekTo(target) {
    const clamped = Math.max(0, Math.min(target, project.frameCount - 1));
    const media = video.current;
    media.pause();
    setFrame(clamped);
    // Seek within the target frame rather than on its media timestamp boundary.
    media.currentTime = (sourceFrame(project, clamped) + 0.5) / project.fps;
  }

  function seek(target) {
    if (ready) seekTo(target);
  }

  function checkMetadata() {
    const media = video.current;
    if (Math.abs(media.duration - project.sourceDuration) > 1 / project.fps) {
      setError('Pilot export does not match the timeline');
      return;
    }
    setError('');
    setMetadataReady(true);
    seekTo(startFrame);
  }

  const resetPosition = useEffectEvent(() => {
    const media = video.current;
    media.pause();
    setFrame(startFrame);
    setError('');
    if (project?.available && media.readyState >= 1) checkMetadata();
    else setMetadataReady(false);
  });

  useEffect(() => {
    resetPosition();
  }, [project?.scenes, project?.available, startFrame]);

  async function toggle() {
    if (!ready) return;
    const media = video.current;
    if (!media.paused) {
      media.pause();
      return;
    }
    try {
      if (media.ended || frame === project.frameCount - 1) seekTo(0);
      await media.play();
    } catch (failure) {
      if (failure.name !== 'AbortError') setError('Playback could not start');
    }
  }

  function sync(time = video.current.currentTime) {
    const media = video.current;
    if (!ready || media.seeking) return;
    const source = Math.floor(time * project.fps + 1e-6);
    const scene = project.scenes.find(({ outFrame }) => source < outFrame);
    if (!scene) {
      seekTo(project.frameCount - 1);
    } else if (source < scene.inFrame) {
      setFrame(scene.timelineStart);
      media.currentTime = (scene.inFrame + 0.5) / project.fps;
    } else {
      setFrame(scene.timelineStart + source - scene.inFrame);
    }
  }

  const syncPlayingFrame = useEffectEvent((time) => {
    if (!video.current.paused) sync(time);
  });

  useEffect(() => {
    const media = video.current;
    if (!media.requestVideoFrameCallback) return;
    let callback;
    function track(_, { mediaTime }) {
      syncPlayingFrame(mediaTime);
      callback = media.requestVideoFrameCallback(track);
    }
    callback = media.requestVideoFrameCallback(track);
    return () => media.cancelVideoFrameCallback(callback);
  }, []);

  const onKeyDown = useEffectEvent((event) => {
    if (!ready || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('button, input, textarea, select, [contenteditable]')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) toggle();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      seek(frame + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });

  useEffect(() => {
    const listen = (event) => onKeyDown(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);

  return {
    frame, ready, playing, error, seek, toggle,
    videoProps: {
      ref: video, src: project?.available ? project.videoSource : undefined,
      onLoadedMetadata: checkMetadata,
      onError: () => setError('Pilot video could not be loaded'),
      onPlay: () => setPlaying(true),
      onPause: () => setPlaying(false),
      onSeeked: () => sync(),
      onTimeUpdate: () => {
        if (video.current.paused || !video.current.requestVideoFrameCallback) sync();
      },
    },
  };
}
