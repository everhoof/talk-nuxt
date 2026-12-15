import { owner } from '../support/chat-data';
import { openChat } from './chat-helpers';
import {
  test,
  expect,
  continueAsGuest,
} from './fixtures';

test('context menus use actual ownership and grants for each action', async ({ api, page }) => {
  api.userRole = 'USER';
  api.messages.at(-1)!.owner = { ...owner, id: 99, username: 'AnotherUser' };
  await openChat(page);
  await page.locator('[data-message-id="650"] .message').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Профиль', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Изменить сообщение' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Удалить сообщение' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('[data-message-id="649"] .message').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Изменить сообщение' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Удалить сообщение' })).toBeVisible();
});

test('guests can inspect profiles without receiving authenticated message actions', async ({ context, page }) => {
  await continueAsGuest(context);
  await openChat(page);
  await expect(page.locator('.users-list__link').first()).toHaveCSS('display', 'flex');
  await page.locator('[data-message-id="650"] .message').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Профиль', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Ответить', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Изменить сообщение' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Удалить сообщение' })).toHaveCount(0);
});
