import {
  expect,
  test,
} from 'vitest';
import { useSsrFixture } from '../support/ssr-fixtures';

const { requestPage } = useSsrFixture();
const session = (token: string) => ({ cookie: `token=${token}; user_id=42` });

test('only the moderator’s concurrent response includes a deleted poll', async () => {
  const [moderator, user, guest] = await Promise.all([
    requestPage('/', session('moderator-token')),
    requestPage('/', session('test-token')),
    requestPage('/'),
  ]);
  for (const response of [moderator, user, guest]) expect(response.status).toBe(200);

  const moderatorHtml = await moderator.text();
  expect(moderatorHtml).toContain('Soft-deleted poll fixture');
  expect(moderatorHtml).toContain('First answer');
  expect(moderatorHtml).toContain('Second answer');
  expect(moderatorHtml).toContain('2026-10-17T01:00:00.000Z');

  const userHtml = await user.text();
  expect(userHtml).toContain('ScrollTester');
  expect(userHtml).not.toContain('Soft-deleted poll fixture');

  const guestHtml = await guest.text();
  expect(guestHtml).toContain('Войти в чат');
  expect(guestHtml).not.toContain('Soft-deleted poll fixture');
});

test('redirects an authenticated user from sign-in to chat', async () => {
  const response = await requestPage('/login', session('test-token'));
  expect(response.status).toBe(302);
  expect(response.headers.get('location')).toBe('/');
});

test('keeps login available and preserves the token when session lookup fails', async () => {
  const response = await requestPage('/login', session('unavailable-token'));
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain('login-form');
  expect(html).toContain('Не удалось проверить сессию');
  expect(response.headers.getSetCookie().some((cookie) => cookie.startsWith('token=;'))).toBe(false);
});

test('clears an expired session cookie and still renders login', async () => {
  const response = await requestPage('/login', session('expired-token'));
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('login-form');
  expect(response.headers.getSetCookie().some((cookie) => cookie.startsWith('token=;'))).toBe(true);
});
