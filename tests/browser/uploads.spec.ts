import type { Page } from '@playwright/test';
import type { CreateMessageMutationVariables } from '../../app/graphql/operations';
import { openChat } from './chat-helpers';
import {
  test,
  expect,
} from './fixtures';

async function attachPicture(page: Page) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.footer__attach-button').click();
  await (await chooser).setFiles({
    name: 'picture.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jY1sAAAAASUVORK5CYII=', 'base64'),
  });
}

test('uploads pictures with authenticated XHR progress and reports upload errors', async ({ page }) => {
  let isRejectUpload = true;
  let uploads = 0;
  let isFailNetwork = false;
  await page.route('**/upload/image', async (route) => {
    uploads++;
    if (isFailNetwork) return route.abort('failed');
    expect(route.request().headers().authorization).toBe('Bearer test-token');
    expect(route.request().headers()['content-type']).toContain('multipart/form-data');
    expect(route.request().postDataBuffer()
      ?.toString()).toContain('filename="picture.png"');
    await route.fulfill({
      status: isRejectUpload ? 422 : 200,
      contentType: 'application/json',
      body: JSON.stringify(isRejectUpload ? { message: 'Image rejected' } : { id: 77 }),
    });
  });
  await openChat(page);
  await attachPicture(page);
  await expect(page.locator('.notification')).toContainText('Image rejected');
  await expect(page.locator('.footer__progress-bar')).toHaveCount(0);
  await page.getByRole('button', { name: 'Закрыть уведомление' }).click();
  isRejectUpload = false;
  const creationRequest = page.waitForRequest((request) => request.method() === 'POST' && request.url().includes('/graphql')
    && request.postDataJSON()?.operationName === 'CreateMessage');
  await attachPicture(page);
  expect((await creationRequest).postDataJSON().variables.pictures).toEqual([77]);
  await expect(page.locator('.footer__progress-bar')).toHaveCount(0);
  expect(uploads).toBe(2);
  isFailNetwork = true;
  await attachPicture(page);
  await expect(page.locator('.notification')).toContainText('Не удалось загрузить изображение');
  await expect(page.locator('.footer__progress-bar')).toHaveCount(0);
});

test('retrying a rejected image message reuses the uploaded attachment', async ({ api, page }) => {
  let uploads = 0;
  const submissions: CreateMessageMutationVariables[] = [];
  api.rejectMessage = true;
  await page.route('**/upload/image', async (route) => {
    uploads++;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 77 }) });
  });
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/graphql')
      && request.postDataJSON()?.operationName === 'CreateMessage') {
      submissions.push(request.postDataJSON().variables);
    }
  });
  await openChat(page);
  await attachPicture(page);
  await expect(page.locator('.footer [role=alert]')).toContainText('Message rejected');
  api.rejectMessage = false;
  await page.getByRole('button', { name: 'Повторить отправку' }).click();
  await expect(page.locator('.footer [role=alert]')).toHaveCount(0);
  expect(uploads).toBe(1);
  expect(submissions.map(({ pictures }) => pictures)).toEqual([[77], [77]]);
  expect(submissions[0].randomId).toBe(submissions[1].randomId);
});
