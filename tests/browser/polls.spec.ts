import {
  makeMessage,
  makePoll,
} from '../support/chat-data';
import { openChat } from './chat-helpers';
import {
  test,
  expect,
} from './fixtures';

test('shows a deleted poll notice without requesting unavailable poll details', async ({ api, page }) => {
  api.messages.push({
    ...makeMessage(651), type: 6, content: '', deletedAt: makeMessage(651).createdAt, poll: null,
  });
  await openChat(page);
  const deletedPoll = page.locator('[data-message-id="651"]');
  await expect(deletedPoll).toContainText('Опрос удалён. Голосование недоступно.');
  await expect(deletedPoll.locator('[role="alert"]')).toHaveCount(0);
  expect(api.operations).not.toContain('GetPoll');
});

test('opens and closes a shared voter modal from a poll action', async ({ api, page }) => {
  api.messages.push(makePoll(651));
  await openChat(page);
  const poll = page.locator('[data-message-id="651"]');
  await poll.getByRole('button', { name: 'Действия с опросом', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Кто проголосовал', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Кто проголосовал', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Всего участников: 2');
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(poll.getByRole('button', { name: 'Действия с опросом', exact: true })).toBeFocused();
});

test('renders results for an active poll in OBS mode', async ({ api, page }) => {
  api.messages[649] = makePoll(650);
  await openChat(page, '/?style=obs');
  await expect(page.locator('.pinned-polls')).toHaveCount(0);
  const poll = page.locator('[data-message-id="650"]');
  await expect(poll.locator('.poll-results')).toBeVisible();
  await expect(poll.locator('.poll-result-item__answer em')).toHaveText('First');
  await expect(poll.locator('.poll-single-choice')).toHaveCount(0);
});

test('edits formatted polls with single-line rich inputs and validates plain text', async ({ api, page }) => {
  await openChat(page, '/poll');
  const question = page.locator('#poll-question');
  await expect(question).toBeFocused();
  await expect(page.locator('.poll-modal button[type="submit"]')).toBeDisabled();
  await question.fill('Formatted question');
  await question.press('ControlOrMeta+a');
  await expect(page.getByRole('button', { name: 'Жирный', exact: true, includeHidden: true })).toBeAttached();
  await question.press('ControlOrMeta+b');
  const first = page.locator('#poll-option-0');
  const second = page.locator('#poll-option-1');
  await first.fill('Same answer');
  await second.fill('Same answer');
  await second.press('ControlOrMeta+a');
  await second.press('ControlOrMeta+i');
  const publish = page.locator('.poll-modal button[type="submit"]');
  await expect(publish).toBeDisabled();
  await second.fill('Different answer');
  await second.press('Shift+Enter');
  await expect(second.locator('p')).toHaveCount(1);
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect.poll(() => api.createdPoll?.question).toContain('<strong>Formatted question</strong>');
  expect(api.createdPoll?.options).toHaveLength(2);
  await expect(page.locator('.poll-modal')).toHaveCount(0);
});

test('formats a poll with the selection toolbar without dismissing its dialog', async ({ page }) => {
  await openChat(page, '/poll');
  const question = page.locator('#poll-question');
  await question.fill('Toolbar formatting');
  await question.press('ControlOrMeta+a');
  const bold = page.getByRole('button', { name: 'Жирный', exact: true });
  await expect(bold).toBeVisible();
  await bold.click();
  await expect(page.locator('.poll-modal')).toBeVisible();
  await expect(question.locator('strong')).toHaveText('Toolbar formatting');
  await expect(bold).toHaveClass(/bubble-button_state_active/);
  await expect(question).toBeFocused();
});
