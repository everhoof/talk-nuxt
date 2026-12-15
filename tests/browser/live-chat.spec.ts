import { makeMessage } from '../support/chat-data';
import {
  appState,
  readAnchor,
  anchorY,
  openChat,
  sendMessage,
  waitForChatLayout,
  setWindowState,
  expectFavicon,
  navigateInChat,
} from './chat-helpers';
import {
  test,
  expect,
} from './fixtures';

test('follows live messages only at the bottom and counts new messages while reading', async ({ api, page }) => {
  await openChat(page);
  const title = await page.title();
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  api.messages.push(makeMessage(651));
  await expect.poll(async () => (await appState(page)).latest).toBe(651);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  await page.locator('.chat').evaluate((el) => {
    el.scrollTop -= 1200;
  });
  await waitForChatLayout(page);
  const anchor = await readAnchor(page);
  api.messages.push(makeMessage(652), makeMessage(653));
  await expect.poll(async () => (await appState(page)).latest).toBe(653);
  await expect.poll(async () => Math.abs((await anchorY(page, anchor.id)) - anchor.y)).toBeLessThan(3);
  await expect(page.locator('.chat__jump')).toContainText('Новых сообщений: 2');
  await expect(page).toHaveTitle(title);
  await expectFavicon(page, 2);
  await setWindowState(page, false);
  await setWindowState(page, true);
  expect((await appState(page)).unread).toBe(2);
  await page.locator('.chat__jump').click();
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  await expect(page.locator('.chat__jump')).toHaveCount(0);
  await expect(page).toHaveTitle(title);
  await expectFavicon(page, 0);
});

test('updates the unread favicon while keeping the title unchanged', async ({ api, page }) => {
  await openChat(page);
  const title = await page.title();
  await setWindowState(page, false);
  api.messages.push(makeMessage(651), makeMessage(652), { ...makeMessage(653), type: 1 });
  await expect.poll(async () => (await appState(page)).unread).toBe(2);
  await expect(page).toHaveTitle(title);
  await expectFavicon(page, 2);
  api.messages.push(...Array.from({ length: 9 }, (_, index) => makeMessage(654 + index)));
  await expect.poll(async () => (await appState(page)).unread).toBe(11);
  await expect(page).toHaveTitle(title);
  await expectFavicon(page, 11);
  await setWindowState(page, true);
  await expect.poll(async () => (await appState(page)).unread).toBe(0);
  await expect(page).toHaveTitle(title);
  await expectFavicon(page, 0);
});

test('counts messages in an unfocused visible window and clears them when focused at latest', async ({ api, page }) => {
  await openChat(page);
  const title = await page.title();
  await setWindowState(page, true, false);
  api.messages.push(makeMessage(651));
  await expect.poll(async () => (await appState(page)).unread).toBe(1);
  await expect(page).toHaveTitle(title);
  await expectFavicon(page, 1);
  await setWindowState(page, true);
  await expect(page).toHaveTitle(title);
  await expectFavicon(page, 0);
});

test('sending from one tab updates the unread favicon without changing the other tab title', async ({
  page,
  context,
}) => {
  await openChat(page);
  const title = await page.title();
  const sender = await context.newPage();
  try {
    await openChat(sender);
    await sender.bringToFront();
    await sendMessage(sender, 'Message sent from another tab');
    await expect.poll(async () => (await appState(page)).latest).toBe(651);
    await expect.poll(async () => (await appState(page)).unread).toBe(1);
    await expect(page).toHaveTitle(title);
    await expectFavicon(page, 1);
    // Each tab polls independently; finish delivery in the sender before moving focus.
    await expect.poll(async () => (await appState(sender)).latest).toBe(651);
    expect((await appState(sender)).unread).toBe(0);
    await page.bringToFront();
    await page.locator('[contenteditable="true"]').click();
    await expect.poll(async () => (await appState(page)).unread).toBe(0);
    await expect(page).toHaveTitle(title);
    await expectFavicon(page, 0);
    await sendMessage(page, 'Reply from the other tab');
    await expect.poll(async () => (await appState(sender)).latest).toBe(652);
    await expect.poll(async () => (await appState(sender)).unread).toBe(1);
    await expect(sender).toHaveTitle(title);
    await expectFavicon(sender, 1);
    expect((await appState(page)).unread).toBe(0);
  } finally {
    await sender.close();
  }
});

test('shows the first live message in an initially empty chat', async ({ api, page }) => {
  api.messages = [];
  await openChat(page, '/', { empty: true });
  expect((await appState(page)).count).toBe(0);
  api.messages.push(makeMessage(1));
  await expect(page.locator('[data-message-id="1"]')).toBeVisible();
  expect((await appState(page)).bottom).toBeLessThan(2);
});

test('refreshes chat data and resumes polling after returning from another page', async ({ api, page }) => {
  await openChat(page);
  await navigateInChat(page, '/reset_password');
  await expect(page.getByRole('link', { name: 'Вернуться в чат' })).toBeVisible();
  api.messages.find((message) => message.id === 650)!.content = '<p>Changed while outside chat</p>';
  const requestsBeforeReturn = api.historyRequests.filter((request) => request.poll).length;
  await page.getByRole('link', { name: 'Вернуться в чат' }).click();
  await expect(page.locator('.chat')).toContainText('Changed while outside chat');
  await expect.poll(() => api.historyRequests.filter((request) => request.poll).length)
    .toBeGreaterThan(requestsBeforeReturn);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
});
