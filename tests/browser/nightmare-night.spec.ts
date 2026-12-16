import { makeMessage } from '../support/chat-data';
import { openChat } from './chat-helpers';
import {
  expect,
  test,
} from './fixtures';

test('Nightmare Night decorations follow the UTC calendar in an open chat', async ({ api, context, page }) => {
  const secondDate = '2026-10-19T12:00:00Z';
  api.messages = [makeMessage(1), { ...makeMessage(2), createdAt: secondDate, updatedAt: secondDate }];
  await page.clock.setFixedTime(new Date('2027-10-16T23:59:59Z'));
  await openChat(page, '/settings');

  const theme = page.locator('html');
  const garland = page.locator('.nightmare-night');
  const pumpkin = page.locator('.messages-separator__pumpkin');
  const preference = page.locator('#settings_nightmare_night');
  const toggle = page.locator('label[for="settings_nightmare_night"]');
  await expect(theme).not.toHaveClass(/page_theme_nightmare-night/);
  await expect(garland).toHaveCount(0);
  await expect(preference).toHaveCount(0);

  await page.clock.setFixedTime(new Date('2027-10-17T00:00:00Z'));
  await expect(theme).toHaveClass(/page_theme_nightmare-night/);
  await expect(garland).toBeVisible();
  await expect(pumpkin).toBeVisible();
  await expect(preference).toBeChecked();

  await toggle.click();
  await expect(preference).not.toBeChecked();
  await expect(garland).toHaveCount(0);
  await toggle.click();
  await expect(garland).toBeVisible();

  await page.clock.setFixedTime(new Date('2027-11-01T00:00:00Z'));
  await expect(theme).not.toHaveClass(/page_theme_nightmare-night/);
  await expect(garland).toHaveCount(0);
  await expect(pumpkin).toHaveCount(0);
  await expect(preference).toHaveCount(0);
  expect((await context.cookies()).find(({ name }) => name === 'settings_nightmare_night')?.value).toBe('true');
});
