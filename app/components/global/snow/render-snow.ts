import {
  advanceFallingFlake,
  createFallingFlake,
} from './snow-motion';

// The animation is decorative, so let it slow down during a stall instead of skipping ahead.
const MAX_FRAME_SECONDS = 0.25;
// Give flakes room to drift on phones without having them sweep across the entire desktop.
const MAX_SWAY_FRACTION = 0.08;
const MAX_SWAY_PIXELS = 125;

export interface SnowViewport {
  width: number;
  height: number;
  scale: number;
  count: number;
}

export type SnowPlayback = 'running' | 'paused' | 'clear';

export interface SnowRenderer {
  resize: (viewport: SnowViewport) => void;
  setPlayback: (playback: SnowPlayback) => void;
  dispose: () => void;
}

// Owns the animation loop and draws the same flakes in a worker or on the main thread.
export function createSnowRenderer(context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) {
  const flakes: ReturnType<typeof createFallingFlake>[] = [];
  let frameId: number | undefined;
  let previousFrame: number | undefined;
  let width = 0;
  let height = 0;
  let maxSway = 0;

  function drawFrame(timestamp: number) {
    frameId = requestAnimationFrame(drawFrame);
    // Frame timestamps are in milliseconds. Flake speeds are expressed per second.
    const seconds = Math.min((timestamp - (previousFrame ?? timestamp)) / 1000, MAX_FRAME_SECONDS);
    previousFrame = timestamp;

    context.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      advanceFallingFlake(flake, seconds);
      const { x, progress, radius, opacity, sway, swayDistance } = flake;
      const centerX = width * x + Math.sin(sway) * maxSway * swayDistance;
      // The entire circle should be beyond the edge before its path starts or ends.
      const centerY = -radius + (height + radius * 2) * progress;
      context.globalAlpha = opacity;
      context.beginPath();
      context.arc(centerX, centerY, radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  function resize(viewport: SnowViewport) {
    width = viewport.width;
    height = viewport.height;
    maxSway = Math.min(width * MAX_SWAY_FRACTION, MAX_SWAY_PIXELS);
    const { scale, count } = viewport;
    context.canvas.width = Math.max(1, Math.round(width * scale));
    context.canvas.height = Math.max(1, Math.round(height * scale));
    // Keep motion and radii in CSS pixels even when the drawing buffer is scaled.
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = '#ffffff';
    // Keep existing paths during resize and spread new flakes over the height immediately.
    if (flakes.length > count) flakes.length = count;
    while (flakes.length < count) flakes.push(createFallingFlake(Math.random()));
  }

  function setPlayback(playback: SnowPlayback) {
    if (playback === 'running') {
      if (frameId === undefined) frameId = requestAnimationFrame(drawFrame);
      return;
    }

    if (frameId !== undefined) cancelAnimationFrame(frameId);
    frameId = undefined;
    // Reset the clock so time spent paused does not move the flakes on resume.
    previousFrame = undefined;
    if (playback === 'clear') context.clearRect(0, 0, width, height);
  }

  function dispose() {
    setPlayback('paused');
    flakes.length = 0;
    // Release the backing bitmap immediately when the main-thread canvas is removed.
    context.canvas.width = 0;
    context.canvas.height = 0;
  }

  return { resize, setPlayback, dispose };
}
