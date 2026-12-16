import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  createTestContext,
  startServer,
  stopServer,
} from '@nuxt/test-utils/e2e';
import {
  startMockApi,
  type Scenario,
} from './mock-api';

export async function startTestApp(getScenario: () => Scenario, env: Record<string, string> = {}) {
  const output = new URL('../../.output/', import.meta.url);
  try {
    await access(new URL('server/index.mjs', output));
  } catch (error) {
    throw new Error('Run pnpm build before running the integration or browser tests.', { cause: error });
  }

  const api = await startMockApi(getScenario);
  const context = createTestContext({
    dev: false,
    build: false,
    nuxtConfig: { nitro: { output: { dir: fileURLToPath(output) } } },
    env: {
      ...env,
      NODE_ENV: 'production',
      NITRO_PORT: '',
      NITRO_HOST: '127.0.0.1',
      NUXT_PUBLIC_GRAPHQL_HTTP_ENDPOINT: api.endpoint,
      NUXT_PUBLIC_GRAPHQL_WS_ENDPOINT: '',
    },
  });

  async function close() {
    try {
      await stopServer();
    } finally {
      await api.close();
    }
  }

  try {
    await startServer();
    return { origin: new URL(context.url!).origin, close };
  } catch (error) {
    await close();
    throw error;
  }
}
