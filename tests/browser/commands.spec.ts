import { owner } from '../support/chat-data';
import {
  appState,
  openChat,
  setWindowState,
  composer,
} from './chat-helpers';
import {
  test,
  expect,
} from './fixtures';

test('shows private command help locally and keeps an unknown topic in the composer', async ({ page }) => {
  let sends = 0;
  await page.route('**/graphql*', async (route) => {
    if (route.request().postDataJSON()?.operationName === 'CreateMessage') sends++;
    await route.continue();
  });
  await openChat(page);
  const editor = composer(page);
  const help = page.locator('.chat__private-help .message-command');
  await editor.fill('/help missing');
  await editor.press('Enter');
  await expect(help).toContainText('Неизвестная команда');
  await expect(editor).toHaveText('/help missing');

  await editor.fill('/help /dice');
  await editor.press('Enter');
  await expect(help.locator('code').first()).toHaveText('/roll [dS | NdS]');
  await expect(editor).toHaveText('');
  expect(sends).toBe(0);
  await page.getByRole('button', { name: 'Закрыть справку по командам' }).click();
  await expect(help).toHaveCount(0);
});

test('shows server dice and public help results as authored messages with unread counts', async ({ page }) => {
  await openChat(page);
  await setWindowState(page, false);
  const editor = composer(page);
  await editor.fill('/dice d6');
  await editor.press('Enter');
  const dice = page.locator('[data-message-id="651"]');
  await expect(dice.locator('.message-command_type_dice')).toContainText('1d6: 4');
  await expect(dice.locator('svg.message-command__icon')).toBeVisible();
  await expect(dice.locator('.message__author-name')).toContainText(owner.username);
  await expect(page.locator('.chat__message').filter({ hasText: '/dice d6' })).toHaveCount(0);

  await editor.fill('/showhelp roll');
  await editor.press('Enter');
  const help = page.locator('[data-message-id="652"] .message-command');
  await expect(help.locator('strong')).toHaveText('Examples');
  await expect(help.locator('code')).toHaveText('/roll d6');
  await expect.poll(async () => (await appState(page)).unread).toBe(2);
  await dice.locator('.message').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Ответить', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Изменить сообщение', exact: true })).toHaveCount(0);
});
