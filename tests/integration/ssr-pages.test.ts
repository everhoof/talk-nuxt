import {
  expect,
  test,
} from 'vitest';
import { useSsrFixture } from '../support/ssr-fixtures';

const { requestPage, operations } = useSsrFixture();

test.each([
  ['/login', 'login-form'],
  ['/register', 'register-form'],
  ['/settings', 'settings-modal'],
])('renders %s as a dialog over server-rendered chat', async (path, form) => {
  const response = await requestPage(path);
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain(form);
  expect(html).toContain('role="dialog"');
  expect(html).toContain('Welcome to chat');
});

test('applies each request’s theme cookie to the rendered page', async () => {
  const light = await requestPage('/', { cookie: 'settings_theme=light' });
  const dark = await requestPage('/');
  expect(await light.text()).toMatch(/<html[^>]+page_theme_light/);
  expect(await dark.text()).toMatch(/<html[^>]+page_theme_dark/);
});

test('renders concurrent requests in their own locale', async () => {
  const [english, russian] = await Promise.all([
    requestPage('/', { language: 'en-US' }),
    requestPage('/'),
  ]);
  expect(await english.text()).toContain('aria-label="Chat messages"');
  expect(await russian.text()).toContain('aria-label="Сообщения чата"');
});

test('reports a missing password reset token without querying chat data', async () => {
  const requestsBeforeReset = operations.length;
  const response = await requestPage('/reset_password');
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('Произошла неизвестная ошибка');

  const resetOperations = operations.slice(requestsBeforeReset);
  for (const operation of ['GetChatData', 'GetActivePolls', 'GetOnline', 'GetVersion']) {
    expect(resetOperations).not.toContain(operation);
  }
});

test('redirects an email confirmation link without a code back to chat', async () => {
  const response = await requestPage('/confirm_email');
  expect(response.status).toBe(302);
  expect(response.headers.get('location')).toBe('/');
});
