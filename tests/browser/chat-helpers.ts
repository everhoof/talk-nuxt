import { waitForHydration } from '@nuxt/test-utils/e2e';
import {
  expect,
  type Page,
} from '@playwright/test';
import {
  owner,
  type TestMessage,
} from '../support/chat-data';

interface MessageStore {
  rawMessages: TestMessage[];
  messages: TestMessage[];
  activePolls: TestMessage[];
  hasOlderMessages: boolean;
  hasNewerMessages: boolean;
  unreadCount: number;
  upsertMessage: (message: TestMessage) => void;
  fetchActivePolls: () => Promise<unknown>;
}

export interface NuxtRoot extends HTMLElement {
  __vue_app__: {
    config: {
      globalProperties: {
        $pinia: {
          _s: {
            get: {
              (name: 'messages'): MessageStore;
              (name: 'auth'): { initialize: () => Promise<void> };
            };
          };
        };
        $nuxt: { $router: { replace: (path: string) => Promise<unknown> } };
      };
    };
  };
}

export const appState = (page: Page) =>
  page.evaluate(() => {
    const store
      = document.querySelector<NuxtRoot>('#__nuxt')!.__vue_app__.config.globalProperties.$pinia._s.get('messages');
    const scroll = document.querySelector<HTMLElement>('.chat')!;
    return {
      count: store.rawMessages.length,
      older: store.hasOlderMessages,
      newer: store.hasNewerMessages,
      bottom: scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop,
      rendered: scroll.querySelectorAll('.chat__message').length,
      latest: store.messages[0]?.id,
      oldest: store.messages.at(-1)?.id,
      unread: store.unreadCount,
    };
  });

export const readAnchor = (page: Page) =>
  page.evaluate(() => {
    const scroll = document.querySelector<HTMLElement>('.chat')!;
    const edge = scroll.getBoundingClientRect().top;
    const row = [...scroll.querySelectorAll<HTMLElement>('.chat__message')].find((e) => e.getBoundingClientRect().bottom > edge);
    if (!row?.dataset.messageId) throw new Error('No message intersects the chat viewport');
    return { id: row.dataset.messageId, y: row.getBoundingClientRect().top - edge };
  });

export const anchorY = (page: Page, id: string) =>
  page
    .locator(`[data-message-id="${id}"]`)
    .evaluate((row) => row.getBoundingClientRect().top - document.querySelector<HTMLElement>('.chat')!.getBoundingClientRect().top);

export async function openChat(page: Page, path = '/', { empty = false } = {}) {
  await page.goto(path);
  await waitForHydration(page, path, 'hydration');
  await expect(page.locator('.chat')).toBeVisible();
  if (!empty) await expect(page.locator('.chat__message').first()).toBeAttached();
}

export async function navigateInChat(page: Page, path: string) {
  await page.evaluate(async (destination) => {
    await document.querySelector<NuxtRoot>('#__nuxt')!.__vue_app__.config.globalProperties.$nuxt.$router.replace(destination);
  }, path);
}

export async function fillSignInForm(page: Page) {
  const username = page.locator('#login_username');
  const password = page.locator('#login_password');
  await username.fill(owner.username);
  await username.press('Enter');
  await expect(password).toBeFocused();
  await password.fill('test-password');
}

export function composer(page: Page) {
  return page.locator('.footer [contenteditable=true]');
}

export async function sendMessage(page: Page, text: string) {
  const editor = composer(page);
  await editor.fill(text);
  await editor.press('Enter');
}

export const setWindowState = (page: Page, isVisible: boolean, isFocused = isVisible) =>
  page.evaluate(
    ({ visible, focused }) => {
      Object.defineProperties(document, {
        hidden: {
          configurable: true,
          get: () => !visible,
        },
        visibilityState: {
          configurable: true,
          get: () => (visible ? 'visible' : 'hidden'),
        },
        hasFocus: { configurable: true, value: () => focused },
      });
      document.dispatchEvent(new Event('visibilitychange'));
      dispatchEvent(new Event(focused ? 'focus' : 'blur'));
    },
    { visible: isVisible, focused: isFocused },
  );

export const expectFavicon = (page: Page, unreadCount: number) =>
  expect
    .poll(() =>
      page.evaluate(async (count) => {
        const path = count === 0 ? '/favicon.png' : `/favicons/unread-${count > 9 ? 'dot' : count}.png`;
        const href = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href;
        const actual = new Uint8Array(await (await fetch(href)).arrayBuffer());
        const expected = new Uint8Array(await (await fetch(path)).arrayBuffer());
        return actual.length === expected.length && actual.every((byte, index) => byte === expected[index]);
      }, unreadCount))
    .toBe(true);

// The virtual list measures rows on animation frames after a scroll event.
export async function waitForChatLayout(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  }));
}
