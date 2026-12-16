import { createSnowRenderer } from '../render-snow';
import type {
  InitSnowWorkerMessage,
  SnowWorkerCommand,
} from './messages';

addEventListener('message', ({ data }: MessageEvent<InitSnowWorkerMessage | SnowWorkerCommand>) => {
  if (data.type !== 'init') return;

  const context = data.canvas.getContext('2d');
  if (!context || typeof requestAnimationFrame !== 'function') {
    postMessage('unsupported');
    return;
  }
  const renderer = createSnowRenderer(context);

  addEventListener('message', ({ data: command }: MessageEvent<SnowWorkerCommand>) => {
    if (command.type === 'resize') renderer.resize(command.viewport);
    else if (command.type === 'playback') renderer.setPlayback(command.playback);
  });
}, { once: true });
