<template>
  <canvas
    :key="rendererMode"
    ref="canvas"
    class="snow"
    :data-renderer="rendererMode"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import { observeSnow } from './observe-snow';
import {
  createSnowRenderer,
  type SnowRenderer,
} from './render-snow';
import { createWorkerSnowRenderer } from './worker/create-worker-renderer';

const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
// Replacing the canvas on fallback is necessary because transfer to a worker is permanent.
const rendererMode = ref<'worker' | 'main'>('worker');

function createMainThreadRenderer(element: HTMLCanvasElement): SnowRenderer | undefined {
  const context = element.getContext('2d');
  if (context) return createSnowRenderer(context);
}

watch(canvas, (element, _, onCleanup) => {
  if (!element) return;

  function fallBack() {
    if (canvas.value === element) rendererMode.value = 'main';
  }

  const isWorker = rendererMode.value === 'worker';
  const renderer = isWorker ? createWorkerSnowRenderer(element, fallBack) : createMainThreadRenderer(element);
  if (!renderer) {
    if (isWorker) fallBack();
    return;
  }

  let stopObserving: () => void;
  try {
    stopObserving = observeSnow(element, renderer.resize, renderer.setPlayback);
  } catch (error) {
    renderer.dispose();
    if (!isWorker) throw error;
    fallBack();
    return;
  }

  onCleanup(() => {
    try {
      stopObserving();
    } finally {
      renderer.dispose();
    }
  });
}, { flush: 'post' });
</script>

<style lang="scss" src="./snow.scss">
</style>
