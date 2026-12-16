import type { CreateMessageMutationVariables } from '../../app/graphql/operations';
import { makeMessage } from '../support/chat-data';
import {
  appState,
  openChat,
  composer,
} from './chat-helpers';
import {
  test,
  expect,
} from './fixtures';

test('displays GraphQL errors through the notification composable', async ({ api, page }) => {
  api.rejectMessage = true;
  await openChat(page);
  await composer(page).fill('Rejected test message');
  await page.getByRole('button', { name: 'Отправить сообщение' }).click();
  await expect(page.locator('.notification')).toContainText('Message rejected');
  await page.getByRole('button', { name: 'Закрыть уведомление' }).click();
  await expect(page.locator('.notification')).toHaveCount(0);
  await expect(page.locator('.chat__message').filter({ hasText: 'Rejected test message' })).toHaveCount(0);
});

test('keeps editor focus while selecting a Tiptap mention from its Reka popup', async ({ page }) => {
  await openChat(page);
  const editor = composer(page);
  await editor.fill('@Scroll');
  await expect(page.locator('.mention-list')).toContainText('ScrollTester');
  await expect(editor).toBeFocused();
  await editor.press('ArrowDown');
  await editor.press('Enter');
  await expect(editor.locator('mention')).toHaveAttribute('data-id', '42');
  await expect(page.locator('.mention-list')).toHaveCount(0);
  await expect(editor).toBeFocused();
  await editor.press('Backspace');
  await editor.press('Backspace');
  await expect(editor.locator('mention')).toHaveCount(0);
  await expect(editor).toHaveText('@');
});

test('formats a chat message with the selection toolbar above the chat', async ({ page }) => {
  await openChat(page);
  const editor = composer(page);
  await editor.fill('Chat toolbar formatting');
  await editor.press('ControlOrMeta+a');
  const bold = page.getByRole('button', { name: 'Жирный', exact: true });
  await bold.click();
  await expect(editor.locator('strong')).toHaveText('Chat toolbar formatting');
  await expect(editor).toBeFocused();
});

test('opens the message context menu at the pointer and loads its content for editing', async ({ page }) => {
  await openChat(page);
  await page.locator('[data-message-id="650"] .message').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Изменить сообщение', exact: true }).click();
  await expect(composer(page)).toHaveText('Message 650');
  await expect(page.locator('.edited-message-preview')).toBeVisible();
});

test('retains a failed send and retries with the same client identity', async ({ page }) => {
  const sent: CreateMessageMutationVariables[] = [];
  let isReject = true;
  await page.route('**/graphql*', async (route) => {
    if (route.request().postDataJSON()?.operationName !== 'CreateMessage') return route.continue();
    sent.push(route.request().postDataJSON().variables);
    if (isReject) return route.abort('failed');
    return route.continue();
  });
  await openChat(page);
  const editor = composer(page);
  await editor.fill('Recover this draft');
  await editor.press('Enter');
  const retry = page.getByRole('button', { name: 'Повторить отправку' });
  await expect(retry).toBeVisible();
  await expect(editor).toHaveText('Recover this draft');
  await expect(page.locator('.message_state_not-delivered')).toHaveCount(0);
  isReject = false;
  await retry.click();
  await expect(editor).toHaveText('');
  await expect(page.locator('.chat__message').filter({ hasText: 'Recover this draft' })).toHaveCount(1);
  expect(sent[0].randomId).toBe(sent[1].randomId);
});

test('a pending send stays at the bottom with a slow client clock and preserves a newer draft', async ({ page }) => {
  const { promise: arrived, resolve: intercepted } = Promise.withResolvers<void>();
  const { promise: response, resolve: release } = Promise.withResolvers<void>();
  await page.route('**/graphql*', async (route) => {
    if (route.request().postDataJSON()?.operationName !== 'CreateMessage') return route.continue();
    intercepted();
    await response;
    return route.continue();
  });
  await page.clock.setFixedTime(new Date(makeMessage(1).createdAt));
  await openChat(page);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  const editor = composer(page);
  await editor.fill('First draft');
  await editor.press('Enter');
  await arrived;
  try {
    const lastRow = page.locator('.chat__message').last();
    await expect(lastRow.locator('.message_state_not-delivered')).toContainText('First draft');
    await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
    await editor.fill('New draft while sending');
  } finally {
    release();
  }
  await expect(page.locator('.footer__send-button')).toBeEnabled();
  await expect(editor).toHaveText('New draft while sending');
  await expect(page.locator('.chat__message').last()).toHaveAttribute('data-message-id', '651');
  await expect(page.locator('.chat__message').filter({ hasText: 'First draft' })).toHaveCount(1);
});

test('a rejected edit can be retried without losing its text or the saved draft', async ({ api, page }) => {
  api.rejectEdit = true;
  await openChat(page);
  const editor = composer(page);
  await editor.fill('Unsent draft');
  await page.locator('[data-message-id="650"] .message').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Изменить сообщение', exact: true }).click();
  await editor.fill('Recover this edit');
  await editor.press('Enter');
  await expect(page.locator('.footer [role=alert]')).toContainText('Edit rejected');
  await expect(page.locator('.edited-message-preview')).toBeVisible();
  await expect(editor).toHaveText('Recover this edit');
  api.rejectEdit = false;
  await page.getByRole('button', { name: 'Повторить отправку' }).click();
  await expect(page.locator('.edited-message-preview')).toHaveCount(0);
  await expect(editor).toHaveText('Unsent draft');
  await expect(page.locator('[data-message-id="650"]')).toContainText('Recover this edit');
});

test('only an empty focused composer handles the edit shortcut', async ({ page }) => {
  await openChat(page);
  const editor = composer(page);
  await editor.fill('Keep this draft');
  await editor.press('ArrowUp');
  await expect(page.locator('.edited-message-preview')).toHaveCount(0);
  await editor.fill('@Scroll');
  await expect(page.locator('.mention-list')).toBeVisible();
  await editor.press('ArrowUp');
  await expect(page.locator('.edited-message-preview')).toHaveCount(0);
  await editor.press('Escape');
  await editor.press('ControlOrMeta+a');
  await editor.press('Backspace');
  await expect(editor).toHaveText('');
  await editor.press('ArrowUp');
  await expect(page.locator('.edited-message-preview')).toBeVisible();
  await editor.press('Escape');
  await expect(page.locator('.edited-message-preview')).toHaveCount(0);
  await page.goto(`/settings`);
  await page.locator('.select__title').click();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(page.locator('.edited-message-preview')).toHaveCount(0);
});
