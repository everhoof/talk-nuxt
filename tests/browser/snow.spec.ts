import {
  navigateInChat,
  openChat,
} from './chat-helpers';
import {
  expect,
  test,
} from './fixtures';

test('the Canvas fallback draws flakes and clears them for reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen');
  });
  await openChat(page);
  const canvas = page.locator('canvas.snow[data-renderer="main"]');
  await expect(canvas).toBeVisible();

  const readCanvasPixels = () => canvas.evaluate((element: HTMLCanvasElement) => {
    const pixels = element.getContext('2d')?.getImageData(0, 0, element.width, element.height).data;
    return pixels?.some((value, index) => index % 4 === 3 && value > 0) ?? false;
  });
  await expect.poll(readCanvasPixels).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(readCanvasPixels).toBe(false);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(readCanvasPixels).toBe(true);
  const surface = await canvas.elementHandle();
  try {
    await navigateInChat(page, '/?style=obs');
    await expect(canvas).toHaveCount(0);
    expect(await surface.evaluate((element: HTMLCanvasElement) => [element.width, element.height])).toEqual([0, 0]);
  } finally {
    await surface.dispose();
  }
});

test('default worker snow draws at full resolution and stays out of OBS mode', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const workerReady = page.waitForEvent('worker');
  await openChat(page);
  const worker = await workerReady;
  const canvas = page.locator('canvas.snow[data-renderer="worker"]');
  await expect(canvas).toBeVisible();
  const readFrame = () => canvas.evaluate(async (element: HTMLCanvasElement) => {
    const bitmap = await createImageBitmap(element);
    const buffer = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = buffer.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const { data } = context.getImageData(0, 0, buffer.width, buffer.height);
    return {
      width: buffer.width,
      height: buffer.height,
      hasSnow: data.some((value, index) => index % 4 === 3 && value > 0),
    };
  });
  await expect.poll(readFrame).toEqual({ width: 1920, height: 1080, hasSnow: true });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(readFrame).toMatchObject({ hasSnow: false });

  const workerClosed = new Promise<void>((resolve) => worker.once('close', () => resolve()));
  await navigateInChat(page, '/?style=obs');
  await workerClosed;
  await expect(page.locator('.page__snow')).toHaveCount(0);
});

test('a worker that fails to load falls back to a fresh canvas', async ({ page }) => {
  await page.route('**/snow.worker-*.js', (route) => route.abort());
  await openChat(page);

  const fallback = page.locator('canvas.snow[data-renderer="main"]');
  await expect(fallback).toBeVisible();
  expect(await fallback.evaluate((canvas: HTMLCanvasElement) => canvas.getContext('2d') !== null)).toBe(true);
});

test('a worker is released when snow observer setup fails', async ({ page }) => {
  await page.addInitScript(() => {
    class FailingSnowObserver extends ResizeObserver {
      override observe(target: Element, options?: ResizeObserverOptions) {
        if (target instanceof HTMLCanvasElement && target.dataset.renderer === 'worker') {
          throw new Error('Snow observer setup failed');
        }
        super.observe(target, options);
      }
    }

    Object.defineProperty(globalThis, 'ResizeObserver', {
      configurable: true,
      writable: true,
      value: FailingSnowObserver,
    });
  });

  await openChat(page);
  await expect(page.locator('canvas.snow[data-renderer="main"]')).toBeVisible();
  expect(page.workers().filter((worker) => worker.url().includes('snow.worker'))).toHaveLength(0);
});
