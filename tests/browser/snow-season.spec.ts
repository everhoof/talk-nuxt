import { openChat } from './chat-helpers';
import {
  expect,
  test,
} from './fixtures';

test.use({ snowMode: 'auto' });

test('an open chat enables and disables snow at the UTC season boundaries', async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: 'settings_snow', value: 'true', url: baseURL! }]);
  await page.clock.setFixedTime(new Date('2027-11-30T23:59:59Z'));
  await openChat(page, '/settings');

  const overlay = page.locator('.page__snow');
  const snowSwitch = page.locator('#settings_snow');
  await expect(overlay).toHaveCount(0);
  await expect(snowSwitch).toHaveCount(0);

  await page.clock.setFixedTime(new Date('2027-12-01T00:00:00Z'));
  await expect(overlay.locator('canvas')).toBeVisible();
  await expect(snowSwitch).toBeChecked();

  await page.clock.setFixedTime(new Date('2028-03-01T00:00:00Z'));
  await expect(overlay).toHaveCount(0);
  await expect(snowSwitch).toHaveCount(0);
  expect((await context.cookies()).find(({ name }) => name === 'settings_snow')?.value).toBe('true');
});
