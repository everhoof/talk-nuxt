import type {
  SnowPlayback,
  SnowViewport,
} from './render-snow';

// A Full HD buffer keeps the tested desktop quality and bounds the pixel cost on larger screens.
const MAX_BUFFER_WIDTH = 1920;
const MAX_BUFFER_HEIGHT = 1080;
// Allow some extra sharpness on high-DPI displays without drawing at their full pixel ratio.
const MAX_PIXEL_RATIO = 1.5;

// Preserve the original density of one flake per eight CSS pixels, capped at the Full HD count.
const WIDTH_PER_FLAKE = 8;
const MAX_FLAKES = MAX_BUFFER_WIDTH / WIDTH_PER_FLAKE;

function measureViewport(element: HTMLCanvasElement): SnowViewport {
  const { clientWidth: width, clientHeight: height } = element;
  const scale = Math.min(
    window.devicePixelRatio || 1,
    MAX_PIXEL_RATIO,
    // A canvas can temporarily have no layout size during mount or resize.
    MAX_BUFFER_WIDTH / Math.max(1, width),
    MAX_BUFFER_HEIGHT / Math.max(1, height),
  );
  const count = Math.min(MAX_FLAKES, Math.ceil(window.innerWidth / WIDTH_PER_FLAKE));

  return {
    width, height, scale, count,
  };
}

function watchMotionPreference(query: MediaQueryList, onChange: () => void) {
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }

  // Older target browsers only support MediaQueryList's legacy listener methods.
  query.addListener(onChange);
  return () => query.removeListener(onChange);
}

// Both Canvas renderers need DOM measurements and playback preferences.
// Read them on the main thread so the worker can stay independent of the page.
export function observeSnow(
  element: HTMLCanvasElement,
  resize: (viewport: SnowViewport) => void,
  setPlayback: (playback: SnowPlayback) => void,
) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let lastViewport: SnowViewport | undefined;

  function syncViewport() {
    const viewport = measureViewport(element);
    // Assigning a canvas size clears its pixels, so skip duplicate observer notifications.
    if (
      lastViewport?.width === viewport.width
      && lastViewport.height === viewport.height
      && lastViewport.scale === viewport.scale
      && lastViewport.count === viewport.count
    ) return;

    lastViewport = viewport;
    resize(viewport);
  }

  function syncPlayback() {
    // Hidden tabs can resume the same frame. Reduced motion should remove the snow entirely.
    const playback = document.hidden ? 'paused' : 'running';
    setPlayback(reducedMotion.matches ? 'clear' : playback);
  }

  const resizeObserver = new ResizeObserver(syncViewport);
  const stopWatchingMotion = watchMotionPreference(reducedMotion, syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);

  function stopObserving() {
    resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', syncPlayback);
    stopWatchingMotion();
  }

  try {
    resizeObserver.observe(element);
    syncViewport();
    syncPlayback();
  } catch (error) {
    stopObserving();
    throw error;
  }

  return stopObserving;
}
