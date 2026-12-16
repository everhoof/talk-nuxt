import type { Page } from '@playwright/test';
import {
  appState,
  openChat,
  fillSignInForm,
  sendMessage,
} from './chat-helpers';
import {
  test,
  expect,
  continueAsGuest,
} from './fixtures';

async function forceLegacyBundle(page: Page) {
  await page.route('**/*', async (route) => {
    if (!route.request().isNavigationRequest()) return route.continue();
    const response = await route.fetch();
    // Exercise the actual nomodule bundle in the current Chromium test runner.
    const body = (await response.text())
      .replaceAll(/<script\b[^>]*\btype="module"[^>]*>[\s\S]*?<\/script>/g, '')
      .replaceAll(/\snomodule(?:="[^"]*")?/g, '');
    await route.fulfill({ response, body });
  });
}

async function maskModernBrowserApis(page: Page) {
  await page.addInitScript(() => {
    for (const key of ['ResizeObserver', 'IntersectionObserver', 'AbortController', 'AbortSignal', 'BigInt', 'DOMException']) {
      Reflect.deleteProperty(globalThis, key);
    }
    // Old engines expose the native DOM event prototype but prohibit constructing EventTarget.
    function NonConstructibleEventTarget() {
      throw new TypeError('Illegal constructor');
    }
    NonConstructibleEventTarget.prototype = EventTarget.prototype;
    Object.defineProperty(globalThis, 'EventTarget', { configurable: true, writable: true, value: NonConstructibleEventTarget });
    for (const key of ['toSorted', 'toReversed', 'at']) Reflect.deleteProperty(Array.prototype, key);
    for (const key of ['Locale', 'PluralRules', 'getCanonicalLocales']) Reflect.deleteProperty(Intl, key);
    Reflect.deleteProperty(Intl.DateTimeFormat.prototype, 'formatToParts');
    Reflect.deleteProperty(Intl.NumberFormat.prototype, 'formatToParts');
    Reflect.deleteProperty(Element.prototype, 'scrollTo');
    Reflect.deleteProperty(CSSStyleDeclaration.prototype, 'scrollBehavior');
    Reflect.deleteProperty(Node.prototype, 'getRootNode');
    Reflect.deleteProperty(Element.prototype, 'getAttributeNames');
    Reflect.deleteProperty(Element.prototype, 'append');
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen');
    Reflect.deleteProperty(Node.prototype, 'isConnected');
    Reflect.deleteProperty(KeyboardEvent.prototype, 'key');
    Object.defineProperties(globalThis, {
      ClipboardEvent: {
        configurable: true,
        value: class {
          constructor() {
            throw new TypeError('Illegal constructor');
          }
        },
      },
      __forceSmoothScrollPolyfill__: { configurable: true, value: true },
    });
  });
}

test('boots legacy production chunks with missing browser APIs', async ({ context, page }) => {
  // Fulfilled navigation responses need explicit permission for the loopback mock API's XHR requests.
  await context.grantPermissions(['local-network-access']);
  const legacyScripts: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('-legacy')) legacyScripts.push(request.url());
  });
  await forceLegacyBundle(page);
  await maskModernBrowserApis(page);
  await continueAsGuest(context);
  await openChat(page, '/login');
  await expect(page.locator('canvas.snow[data-renderer="main"]')).toBeVisible();
  await fillSignInForm(page);
  await page.locator('.login-modal__button').click();
  await expect(page.locator('.login-modal')).toHaveCount(0);
  await expect(page.locator('.aside-footer__username')).toHaveText('ScrollTester');
  await sendMessage(page, 'Legacy bundle message');
  await expect(page.locator('.chat')).toContainText('Legacy bundle message');
  await expect.poll(async () => (await appState(page)).latest).toBe(651);
  const loadedCount = (await appState(page)).count;
  await page.locator('.chat').evaluate((element) => {
    element.scrollTop = 0;
  });
  await expect.poll(async () => (await appState(page)).count).toBeGreaterThan(loadedCount);
  await page.getByRole('button', { name: 'Меню профиля' }).click();
  await page.getByRole('menuitem', { name: 'Настройки', exact: true }).click();
  await page.getByRole('combobox').click();
  await page.getByRole('option').nth(1)
    .click();
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  expect(legacyScripts.length).toBeGreaterThan(0);
});

test('pastes formatted HTML without modern DOM serialization or replacement APIs', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Element.prototype, 'getHTML');
    Reflect.deleteProperty(Element.prototype, 'replaceWith');
  });
  await openChat(page, '/poll');
  const question = page.locator('#poll-question');
  await question.focus();
  await question.evaluate((element) => {
    const data = new DataTransfer();
    data.setData('text/html', '<div>Hello <strong>world</strong></div><p>Second line</p>');
    data.setData('text/plain', 'Hello world\nSecond line');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    // Synthetic paste events need an explicit payload in Firefox.
    Object.defineProperty(event, 'clipboardData', { value: data });
    element.dispatchEvent(event);
  });
  await expect(question).toHaveText('Hello world Second line');
  await expect(question.locator('strong')).toHaveText('world');
  await expect(question.locator('p')).toHaveCount(1);
});
