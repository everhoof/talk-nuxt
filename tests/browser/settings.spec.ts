import { openChat } from './chat-helpers';
import {
  test,
  expect,
} from './fixtures';

test('persists settings through Nuxt cookies after a reload', async ({ context, page }) => {
  await openChat(page, '/settings');
  await page.locator('label[for="settings_theme"]').click();
  await page.locator('label[for="settings_compact"]').click();
  await expect(page.locator('html')).toHaveClass(/page_theme_light/);
  await expect.poll(async () => (await context.cookies()).find((cookie) => cookie.name === 'settings_theme')?.value).toBe('light');
  await expect.poll(async () => (await context.cookies()).find((cookie) => cookie.name === 'settings_compact')?.value).toBe('false');
  await page.reload();
  await expect(page.locator('#settings_theme')).not.toBeChecked();
  await expect(page.locator('#settings_compact')).not.toBeChecked();
  await expect(page.locator('html')).toHaveClass(/page_theme_light/);
});

test('enables snow by default and persists the snow preference', async ({ context, page }) => {
  const snow = page.locator('#settings_snow');
  const toggle = page.locator('label[for="settings_snow"]');
  const overlay = page.locator('.page__snow');
  const renderer = overlay.locator('canvas');

  await openChat(page, '/settings?style=obs');
  await expect(overlay).toHaveCount(0);

  const firstWorkerReady = page.waitForEvent('worker');
  await openChat(page, '/settings');
  const firstWorker = await firstWorkerReady;
  await expect(snow).toBeChecked();
  await expect(renderer).toBeVisible();

  const firstWorkerClosed = new Promise<void>((resolve) => firstWorker.once('close', () => resolve()));
  await toggle.click();
  await firstWorkerClosed;
  await expect(snow).not.toBeChecked();
  await expect(overlay).toHaveCount(0);
  const preference = async () => (await context.cookies()).find(({ name }) => name === 'settings_snow');
  await expect.poll(async () => (await preference())?.value).toBe('false');
  expect((await preference())?.expires).toBeGreaterThan(Date.now() / 1000);

  await page.reload();
  await expect(snow).not.toBeChecked();
  await expect(overlay).toHaveCount(0);

  const secondWorkerReady = page.waitForEvent('worker');
  await toggle.click();
  const secondWorker = await secondWorkerReady;
  await expect(snow).toBeChecked();
  await expect(renderer).toBeVisible();
  await expect.poll(async () => (await preference())?.value).toBe('true');

  const secondWorkerClosed = new Promise<void>((resolve) => secondWorker.once('close', () => resolve()));
  await toggle.click();
  await secondWorkerClosed;
  await expect(overlay).toHaveCount(0);
  expect(page.workers().filter((worker) => worker.url().includes('snow.worker'))).toHaveLength(0);
});

test('hydrates consistently when the server language differs from navigator.language', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    locale: 'ru-RU',
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'language', { get: () => 'en-US' });
  });
  const errors: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  try {
    await openChat(page);
    await expect(page.locator('.chat')).toHaveAttribute('aria-label', 'Сообщения чата');
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test('selects a setting with keyboard navigation through Reka Select', async ({ page }) => {
  await openChat(page, '/settings');
  const select = page.getByRole('combobox');
  await select.focus();
  await select.press('ArrowDown');
  await page.getByRole('option').nth(1)
    .click();
  await expect(select).toBeFocused();
  await expect(page.getByRole('listbox')).toHaveCount(0);
});
