import {
  afterAll,
  beforeAll,
} from 'vitest';
import {
  makeMessage,
  makePoll,
} from './chat-data';
import { createScenario } from './mock-api';
import { startTestApp } from './test-app';

export function useSsrFixture() {
  const message = { ...makeMessage(1), content: '<p>Welcome to chat</p>' };
  const poll = makePoll(2);
  const scenario = createScenario([
    message,
    {
      ...poll,
      deletedAt: '2026-10-17T01:00:00.000Z',
      deletedBy: poll.owner,
      poll: {
        ...poll.poll,
        question: 'Soft-deleted poll fixture',
        options: [
          { id: 11, label: 'First answer', votes: 1 },
          { id: 12, label: 'Second answer', votes: 1 },
        ],
      },
    },
  ]);
  scenario.userRole = 'USER';

  let app: Awaited<ReturnType<typeof startTestApp>>;
  beforeAll(async () => {
    app = await startTestApp(() => scenario);
  }, 30_000);
  afterAll(async () => {
    await app?.close();
  });

  function requestPage(path: string, { cookie = '', language = 'ru' } = {}) {
    return fetch(new URL(path, app.origin), {
      redirect: 'manual',
      headers: { 'Accept-Language': language, Cookie: cookie },
    });
  }

  return { requestPage, operations: scenario.operations };
}
