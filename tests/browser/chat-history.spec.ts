import {
  makeMessage,
  makePoll,
} from '../support/chat-data';
import {
  appState,
  readAnchor,
  anchorY,
  openChat,
  waitForChatLayout,
  type NuxtRoot,
} from './chat-helpers';
import {
  test,
  expect,
} from './fixtures';

test('anchors dynamic rows while evicting and refetching opposite history pages', async ({ api, page }) => {
  await openChat(page);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  expect((await appState(page)).rendered).toBeLessThan(80);
  await expect(page.getByRole('heading', { name: 'Variable height poll' })).toBeAttached();
  for (const oldest of [451, 351, 251, 151, 51]) {
    await page.locator('.chat').evaluate((el) => {
      el.scrollTop = 600;
    });
    await waitForChatLayout(page);
    const anchor = await readAnchor(page);
    await expect.poll(async () => (await appState(page)).oldest).toBe(oldest);
    await expect.poll(async () => Math.abs((await anchorY(page, anchor.id)) - anchor.y)).toBeLessThan(3);
    expect((await appState(page)).rendered).toBeLessThan(80);
    expect((await appState(page)).count).toBe(Math.min(651 - oldest, 500));
  }
  expect((await appState(page)).latest).toBe(550);
  expect((await appState(page)).newer).toBe(true);

  await page.locator('.chat').evaluate((el) => {
    el.scrollTop = el.scrollHeight - el.clientHeight - 600;
  });
  await waitForChatLayout(page);
  const anchor = await readAnchor(page);
  await expect.poll(async () => (await appState(page)).latest).toBe(650);
  await expect.poll(async () => Math.abs((await anchorY(page, anchor.id)) - anchor.y)).toBeLessThan(3);
  expect(await appState(page)).toMatchObject({ count: 500, oldest: 151, older: true });

  await page.locator('.chat').evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect.poll(async () => (await appState(page)).newer).toBe(false);
  api.messages.push(makeMessage(651));
  await expect.poll(async () => (await appState(page)).latest).toBe(651);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  expect(await appState(page)).toMatchObject({ count: 500, oldest: 152 });
});

test('keeps the bottom pinned when a visible message grows', async ({ page }) => {
  await openChat(page);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  await page.evaluate(() => {
    const store
      = document.querySelector<NuxtRoot>('#__nuxt')!.__vue_app__.config.globalProperties.$pinia._s.get('messages');
    store.upsertMessage({ ...store.messages[0], content: '<p>Growing content</p>'.repeat(40) });
  });
  await expect(page.getByText('Growing content', { exact: true }).first()).toBeAttached();
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
});

test('preserves the visible message when a measured row above it grows', async ({ page }) => {
  await openChat(page);
  await page.locator('.chat').evaluate((el) => {
    el.scrollTop = 1400;
  });
  await waitForChatLayout(page);
  const anchor = await readAnchor(page);
  await page.evaluate(() => {
    const viewport = document.querySelector<HTMLElement>('.chat')!.getBoundingClientRect().top;
    const above = [...document.querySelectorAll<HTMLElement>('.chat__message')]
      .findLast((row) => row.getBoundingClientRect().bottom < viewport);
    const store
      = document.querySelector<NuxtRoot>('#__nuxt')!.__vue_app__.config.globalProperties.$pinia._s.get('messages');
    const message = store.rawMessages.find((m) => m.id === Number(above?.dataset.messageId));
    if (!message) throw new Error('No rendered message above the viewport');
    store.upsertMessage({ ...message, content: '<p>Expanded row</p>'.repeat(20) });
  });
  await expect(page.getByText('Expanded row', { exact: true }).first()).toBeAttached();
  await expect.poll(async () => Math.abs((await anchorY(page, anchor.id)) - anchor.y)).toBeLessThan(3);
});

test('shows a retry after a failed history page and stops requesting exhausted history', async ({ api, page }) => {
  await openChat(page);
  api.failOlder = true;
  await page.locator('.chat').evaluate((el) => {
    el.scrollTop = 600;
  });
  const retry = page.locator('.chat__status_direction_older button');
  await expect(retry).toBeVisible();
  const failedCount = api.historyRequests.filter((r) => r.reverse && r.lastId).length;
  await page.waitForTimeout(500);
  expect(api.historyRequests.filter((r) => r.reverse && r.lastId).length).toBe(failedCount);
  await retry.click();
  await expect.poll(async () => (await appState(page)).count).toBe(200);
  for (const oldest of [351, 251, 151, 51, 1]) {
    await page.locator('.chat').evaluate((el) => {
      el.scrollTop = 600;
    });
    await expect.poll(async () => (await appState(page)).oldest).toBe(oldest);
  }
  expect((await appState(page)).older).toBe(false);
  const completed = api.historyRequests.filter((r) => r.reverse && r.lastId).length;
  await page.locator('.chat').evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.waitForTimeout(500);
  expect(api.historyRequests.filter((r) => r.reverse && r.lastId).length).toBe(completed);
});

test('jumping from dated history includes the latest message and discards an in-flight page', async ({ api, page }) => {
  api.historyDelay = 600;
  await openChat(page, `/?from=${encodeURIComponent(makeMessage(350).createdAt)}`);
  const jump = page.locator('.chat__jump');
  await expect(jump).toBeVisible();
  const chevron = jump.locator('.chat__jump-icon path');
  await expect(chevron).toBeVisible();
  await expect(chevron).toHaveCSS('stroke-width', '2px');
  await expect(chevron).toHaveCSS('stroke', await jump.evaluate((button) => getComputedStyle(button).color));
  await expect.poll(() => api.historyRequests.some((r) => !r.poll && r.lastId === 350 && !r.reverse)).toBe(true);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  const historyRequests = api.historyRequests.filter((request) => !request.poll).length;
  const chat = page.locator('.chat');
  await chat.evaluate((viewport) => {
    const deadline = performance.now() + 3000;
    function sample() {
      const remaining = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
      if (remaining > 100 && remaining < viewport.clientHeight - 100) {
        viewport.dataset.scrolledToLatest = 'true';
      } else if (performance.now() < deadline) {
        requestAnimationFrame(sample);
      }
    }
    requestAnimationFrame(sample);
  });
  await jump.click();
  await expect.poll(async () => (await appState(page)).latest).toBe(650);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  await page.waitForTimeout(700);
  expect((await appState(page)).count).toBe(100);
  expect((await appState(page)).newer).toBe(false);
  await expect(chat).toHaveAttribute('data-scrolled-to-latest', 'true');
  const afterJump = api.historyRequests.filter((request) => !request.poll).slice(historyRequests);
  expect(afterJump).toHaveLength(1);
  expect(afterJump[0]).toMatchObject({ count: 100, reverse: true });
  expect(afterJump[0].lastId).toBeUndefined();
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`returns to the latest messages with reduced motion set to ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await openChat(page);
    const chat = page.locator('.chat');
    await chat.evaluate((viewport) => {
      viewport.scrollTop = viewport.scrollHeight - viewport.clientHeight - 700;
    });
    const jump = page.locator('.chat__jump');
    await expect(jump).toBeVisible();
    await chat.evaluate((viewport) => {
      const start = viewport.scrollTop;
      const end = viewport.scrollHeight - viewport.clientHeight;
      viewport.addEventListener('scroll', () => {
        if (viewport.scrollTop > start + 80 && viewport.scrollTop < end - 80) {
          viewport.dataset.scrolledThroughHistory = 'true';
        }
      });
    });

    await jump.click();

    await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
    await expect(jump).toHaveCount(0);
    expect(await chat.getAttribute('data-scrolled-through-history')).toBe(reducedMotion === 'reduce' ? null : 'true');
  });
}

test('keeps the latest messages visible on a mobile viewport', async ({ api, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openChat(page);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  api.messages.push(makeMessage(651));
  await expect.poll(async () => (await appState(page)).latest).toBe(651);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
});

test('replays messages after the requested time without overlapping history requests', async ({ api, page }) => {
  const first = makeMessage(1);
  const secondTime = new Date(Date.parse(first.createdAt) + 1000).toISOString();
  api.messages = [first, { ...makeMessage(2), createdAt: secondTime, updatedAt: secondTime }];
  await openChat(page, `/?play=true&from=${encodeURIComponent(first.createdAt)}`);
  await expect(page.locator('[data-message-id="1"]')).toBeAttached();
  await expect(page.locator('[data-message-id="2"]')).toBeAttached();
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  expect(api.historyRequests.filter((r) => !r.poll && !r.reverse).length).toBe(1);
});

test('opens a pinned poll outside loaded history and returns to the latest messages', async ({ api, page }) => {
  api.messages[119] = makePoll(120);
  await openChat(page);
  const pinned = page.locator('.pinned-polls');
  await expect(pinned.locator('strong')).toHaveText('Formatted');
  await expect(page.locator('[data-message-id="120"]')).toHaveCount(0);
  api.historyDelay = 500;
  await page.locator('.chat').evaluate((el) => {
    el.scrollTop = 600;
  });
  await expect.poll(() => api.historyRequests.some((r) => r.lastId === 551 && r.reverse && !r.poll)).toBe(true);
  await pinned.locator('button').click();
  const poll = page.locator('[data-message-id="120"]');
  await expect(poll).toBeVisible();
  await expect(poll).toHaveClass(/chat__message_state_highlighted/);
  await expect(poll.locator('.message-poll__question strong')).toHaveText('Formatted');
  await expect(poll.locator('.poll-single-choice em')).toHaveText('First');
  await expect.poll(async () => (await appState(page)).count).toBe(99);
  await page.locator('.chat__jump').click();
  await expect.poll(async () => (await appState(page)).latest).toBe(650);
  await expect.poll(async () => (await appState(page)).bottom).toBeLessThan(2);
  await expect(page.locator('.chat__jump')).toHaveCount(0);
});
