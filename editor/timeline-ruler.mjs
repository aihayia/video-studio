export function getTimelineMajorTickInterval(duration, pixelsPerSecond, frameRate) {
  const zoomIntervals = [
    0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600,
  ];
  let interval;
  if (Number.isFinite(pixelsPerSecond) && pixelsPerSecond > 0) {
    interval = zoomIntervals.find((candidate) => candidate * pixelsPerSecond >= 88) ?? 3600;
  } else {
    const durationIntervals = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];
    interval = durationIntervals.find((candidate) => candidate >= duration / 6) ?? 60;
  }
  if (Number.isFinite(frameRate) && frameRate > 0) {
    return Math.max(1, Math.ceil(interval * frameRate - 1e-6)) / frameRate;
  }
  return interval;
}
