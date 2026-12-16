import {
  expect,
  test as base,
  type BrowserContext,
} from '@playwright/test';
import {
  makeMessage,
  makePoll,
} from '../support/chat-data';
import {
  createScenario,
  type Scenario,
} from '../support/mock-api';
import { startTestApp } from '../support/test-app';

function chatScenario() {
  const messages = Array.from({ length: 650 }, (_, index) => makeMessage(index + 1));
  const poll = makePoll(640);
  messages[639] = {
    ...poll,
    poll: {
      ...poll.poll,
      question: 'Variable height poll',
      isClosed: true,
      closedAt: poll.createdAt,
      totalVotes: 0,
    },
  };
  return createScenario(messages);
}

interface WorkerApp { origin: string; setScenario: (scenario: Scenario) => void }
type SnowMode = 'auto' | 'true' | 'false';

export const test = base.extend<{ api: Scenario }, { testApp: WorkerApp; snowMode: SnowMode }>({
  snowMode: ['true', { scope: 'worker', option: true }],

  testApp: [async ({ snowMode }, use) => {
    let scenario = createScenario([]);
    const app = await startTestApp(() => scenario, { NUXT_PUBLIC_SNOW_ENABLED: snowMode });
    try {
      await use({
        origin: app.origin,
        setScenario: (next) => {
          scenario = next;
        },
      });
    } finally {
      await app.close();
    }
  }, { scope: 'worker' }],

  api: [async ({ testApp }, use) => {
    const scenario = chatScenario();
    testApp.setScenario(scenario);
    await use(scenario);
  }, { auto: true }],

  baseURL: async ({ testApp }, use) => {
    await use(testApp.origin);
  },

  context: async ({ context, testApp }, use) => {
    await context.addCookies([
      { name: 'token', value: 'test-token', url: testApp.origin },
      { name: 'user_id', value: '42', url: testApp.origin },
      { name: 'politics_restricted_showed', value: '1', url: testApp.origin },
    ]);

    const errors: string[] = [];
    context.on('page', (page) => {
      page.on('pageerror', (error) => {
        errors.push(error.message);
      });
    });
    await use(context);
    expect(errors).toEqual([]);
  },
});

export async function continueAsGuest(context: BrowserContext) {
  await context.clearCookies({ name: /^(token|user_id)$/ });
}

export { expect } from '@playwright/test';
