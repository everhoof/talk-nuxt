import { makePoll } from '../support/chat-data';
import {
  openChat,
  navigateInChat,
  fillSignInForm,
  composer,
  type NuxtRoot,
} from './chat-helpers';
import {
  test,
  expect,
  continueAsGuest,
} from './fixtures';

test('signs in and out while message polling is in flight', async ({ api, context, page }) => {
  await continueAsGuest(context);
  api.pollDelay = 2000;
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await openChat(page, '/login');
  await fillSignInForm(page);
  await expect.poll(() => api.pendingPolls).toBeGreaterThan(0);
  await page.locator('.login-modal').getByRole('button', { name: 'Войти', exact: true })
    .click();
  await expect(page.locator('.login-modal')).toHaveCount(0);
  await expect(page.locator('.aside-footer__username')).toHaveText('ScrollTester');
  await page.locator('.aside-footer__profile').click();
  await expect.poll(() => api.pendingPolls).toBeGreaterThan(0);
  await page.getByRole('menuitem', { name: 'Выйти', exact: true }).click();
  await expect(page.locator('.aside-footer')).toHaveCount(0);
  const pollCount = api.historyRequests.filter((request) => request.poll).length;
  await expect.poll(() => api.historyRequests.filter((request) => request.poll).length).toBeGreaterThan(pollCount);
  expect(consoleErrors).toEqual([]);
});

test('can retry an unresolved session and sign out using the profile menu', async ({ api, page }) => {
  api.rejectSession = true;
  await openChat(page, '/login');
  await expect(page.getByRole('alert')).toContainText('Не удалось проверить сессию');
  await expect(page).toHaveURL(/\/login$/);
  api.rejectSession = false;
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(page.locator('.aside-footer__username')).toHaveText('ScrollTester');
  await expect(page).toHaveURL('/');
  const trigger = page.getByRole('button', { name: 'Меню профиля' });
  await trigger.focus();
  await trigger.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Профиль', exact: true })).toBeFocused();
  await page.getByRole('menuitem', { name: 'Выйти', exact: true }).click();
  await expect(page.locator('.aside-footer')).toHaveCount(0);
});

test('email confirmation refreshes the matching session before returning to chat', async ({ api, page }) => {
  api.emailConfirmed = false;
  await openChat(page);
  await expect(page.locator('.page__reminder')).toBeVisible();
  await navigateInChat(page, '/confirm_email?code=matching-account');
  await expect(page.locator('.email-confirmed-modal')).toBeVisible();
  await page.locator('.email-confirmed-modal__button').click();
  await expect(page.locator('.page__reminder')).toHaveCount(0);
  await expect(composer(page)).toBeVisible();
});

test('confirming another account preserves the current session', async ({ api, page }) => {
  api.emailConfirmed = false;
  api.confirmationOwnerId = 99;
  await openChat(page);
  await navigateInChat(page, '/confirm_email?code=another-account');
  await expect(page.locator('.email-confirmed-modal')).toBeVisible();
  await expect(page.locator('.aside-footer__username')).toHaveText('ScrollTester');
  await expect(page.locator('.page__reminder')).toBeVisible();
});

test('guest confirmation does not sign in to the confirmed account', async ({ context, page }) => {
  await continueAsGuest(context);
  await page.goto(`/confirm_email?code=guest-account`);
  await expect(page.locator('.email-confirmed-modal')).toBeVisible();
  await expect(page.locator('.aside-footer')).toHaveCount(0);
});

test('opens a user profile from a direct link', async ({ page }) => {
  await openChat(page, '/profile/42');
  await expect(page.locator('.profile-modal__username')).toHaveText('ScrollTester');
});

test('a session refresh cannot reuse or apply an earlier active-poll response', async ({ page }) => {
  const { promise: arrived, resolve: intercepted } = Promise.withResolvers<void>();
  const { promise: response, resolve: release } = Promise.withResolvers<void>();
  let shouldHoldPoll = false;
  let hasHeldPoll = false;
  let freshRequests = 0;
  await page.route('**/graphql*', async (route) => {
    if (route.request().postDataJSON()?.operationName !== 'GetActivePolls' || !shouldHoldPoll) return route.continue();
    if (!hasHeldPoll) {
      hasHeldPoll = true;
      intercepted();
      await response;
      return route.fulfill({
        status: 200, contentType: 'application/json', body: JSON.stringify({ data: { getActivePolls: [makePoll(999)] } }),
      });
    }
    freshRequests++;
    return route.continue();
  });
  await openChat(page);
  shouldHoldPoll = true;
  await page.evaluate(() => {
    const pinia = document.querySelector<NuxtRoot>('#__nuxt')!.__vue_app__.config.globalProperties.$pinia;
    Object.defineProperty(globalThis, 'previousPollRefresh', {
      configurable: true,
      value: pinia._s.get('messages').fetchActivePolls(),
    });
  });
  await arrived;
  try {
    await page.evaluate(async () => {
      const pinia = document.querySelector<NuxtRoot>('#__nuxt')!.__vue_app__.config.globalProperties.$pinia;
      await pinia._s.get('auth').initialize();
    });
    await expect.poll(() => freshRequests).toBeGreaterThan(0);
  } finally {
    release();
  }
  await page.evaluate(async () => {
    await (globalThis as typeof globalThis & { previousPollRefresh: Promise<unknown> }).previousPollRefresh;
  });
  const polls = await page.evaluate(() => document.querySelector<NuxtRoot>('#__nuxt')!.__vue_app__.config.globalProperties.$pinia._s.get('messages').activePolls.map(({ id }) => id));
  expect(polls).not.toContain(999);
});
