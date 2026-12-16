import type { SnowRenderer } from '../render-snow';
import type {
  InitSnowWorkerMessage,
  SnowWorkerCommand,
} from './messages';

// Present the same rendering controls as Canvas on the main thread.
export function createWorkerSnowRenderer(element: HTMLCanvasElement, fallBack: () => void): SnowRenderer | undefined {
  if (typeof element.transferControlToOffscreen !== 'function') return;

  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL('snow.worker.ts', import.meta.url), { type: 'module' });
    const canvas = element.transferControlToOffscreen();
    const init: InitSnowWorkerMessage = { type: 'init', canvas };
    worker.postMessage(init, [canvas]);
  } catch {
    worker?.terminate();
    return;
  }

  const activeWorker = worker;
  function onError(event: ErrorEvent) {
    event.preventDefault();
    fallBack();
  }

  function onMessage({ data }: MessageEvent) {
    if (data === 'unsupported') fallBack();
  }

  activeWorker.addEventListener('error', onError);
  activeWorker.addEventListener('message', onMessage);

  function send(command: SnowWorkerCommand) {
    activeWorker.postMessage(command);
  }

  return {
    resize: (viewport) => send({ type: 'resize', viewport }),
    setPlayback: (playback) => send({ type: 'playback', playback }),
    dispose() {
      activeWorker.removeEventListener('error', onError);
      activeWorker.removeEventListener('message', onMessage);
      activeWorker.terminate();
    },
  };
}
