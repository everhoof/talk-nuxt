import {
  expect,
  test,
} from 'vitest';
import { createScenario } from '../support/mock-api';
import { startTestApp } from '../support/test-app';

test('a deployment can disable snow even when a visitor has enabled it', async () => {
  const scenario = createScenario([]);
  const app = await startTestApp(() => scenario, { NUXT_PUBLIC_SNOW_ENABLED: 'false' });
  try {
    const response = await fetch(new URL('/settings', app.origin), {
      headers: { Cookie: 'settings_snow=true', 'Accept-Language': 'ru' },
    });
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('settings-modal');
    expect(html).not.toContain('class="page__snow"');
    expect(html).not.toContain('id="settings_snow"');
    expect(response.headers.getSetCookie().some((cookie) => cookie.startsWith('settings_snow='))).toBe(false);
  } finally {
    await app.close();
  }
}, 30_000);
