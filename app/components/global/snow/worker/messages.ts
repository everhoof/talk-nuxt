import type {
  SnowPlayback,
  SnowViewport,
} from '../render-snow';

export interface InitSnowWorkerMessage {
  type: 'init';
  canvas: OffscreenCanvas;
}

interface ResizeSnowWorkerMessage {
  type: 'resize';
  viewport: SnowViewport;
}

interface PlaybackSnowWorkerMessage {
  type: 'playback';
  playback: SnowPlayback;
}

export type SnowWorkerCommand = ResizeSnowWorkerMessage | PlaybackSnowWorkerMessage;
