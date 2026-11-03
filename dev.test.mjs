import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from './dev-env.js';
import { inspectVitePort, monitorReusedAPI } from './dev.mjs';

test('parses comments, exported keys, quoted values, and inline comments', () => {
  assert.deepEqual(
    parseEnv(`
# local config
export HTTP_ADDR=127.0.0.1:8080
X_BEARER_TOKEN=
X_SEARCH_QUERY='(AI OR "machine learning") -is:retweet' # query
POSTGRES_PASSWORD="local password"
`),
    {
      HTTP_ADDR: '127.0.0.1:8080',
      X_BEARER_TOKEN: '',
      X_SEARCH_QUERY: '(AI OR "machine learning") -is:retweet',
      POSTGRES_PASSWORD: 'local password',
    },
  );
});

test('reports malformed environment lines', () => {
  assert.throws(() => parseEnv('DATABASE_URL'), /line 1/);
  assert.throws(() => parseEnv('KEY="unfinished'), /line 1/);
});

test('starts a managed Go API when a reused API disappears', async () => {
  let healthChecks = 0;
  let starts = 0;
  let readyChild;
  const child = { name: 'managed-api' };

  await monitorReusedAPI({
    url: 'http://127.0.0.1:8080/api/health',
    api: { host: '127.0.0.1', port: 8080, target: '127.0.0.1:8080' },
    isStopping: () => false,
    checkAPI: async () => {
      healthChecks += 1;
      return healthChecks === 2;
    },
    checkPort: async () => false,
    startBackend: () => {
      starts += 1;
      return child;
    },
    waitUntilReady: async (backend) => {
      readyChild = backend;
    },
    pause: async () => {},
    pollIntervalMs: 0,
    failureLimit: 2,
  });

  assert.equal(starts, 1);
  assert.equal(readyChild, child);
  assert.equal(healthChecks, 4);
});

test('allows transient reused API health-check failures', async () => {
  let healthChecks = 0;
  let pauses = 0;
  let stopping = false;
  let starts = 0;

  await monitorReusedAPI({
    url: 'http://127.0.0.1:8080/api/health',
    api: { host: '127.0.0.1', port: 8080, target: '127.0.0.1:8080' },
    isStopping: () => stopping,
    checkAPI: async () => {
      healthChecks += 1;
      return healthChecks === 3;
    },
    checkPort: async () => false,
    startBackend: () => {
      starts += 1;
      return {};
    },
    waitUntilReady: async () => {},
    pause: async () => {
      pauses += 1;
      if (pauses === 4) stopping = true;
    },
    pollIntervalMs: 0,
    failureLimit: 3,
  });

  assert.equal(starts, 0);
  assert.equal(healthChecks, 3);
});

test('fails clearly when an unhealthy reused API still owns its port', async () => {
  await assert.rejects(
    monitorReusedAPI({
      url: 'http://127.0.0.1:8080/api/health',
      api: { host: '127.0.0.1', port: 8080, target: '127.0.0.1:8080' },
      isStopping: () => false,
      checkAPI: async () => false,
      checkPort: async () => true,
      startBackend: () => {
        throw new Error('must not start');
      },
      waitUntilReady: async () => {},
      pause: async () => {},
      pollIntervalMs: 0,
      failureLimit: 2,
    }),
    /still occupied/,
  );
});

test('reuses a healthy XO frontend without treating its port as a conflict', async () => {
  let portChecks = 0;
  const isReady = await inspectVitePort({
    url: 'http://127.0.0.1:5173',
    host: '127.0.0.1',
    port: 5173,
    checkFrontend: async () => true,
    checkPort: async () => {
      portChecks += 1;
      return true;
    },
  });

  assert.equal(isReady, true);
  assert.equal(portChecks, 0);
});

test('starts Vite when its configured port is free', async () => {
  const isReady = await inspectVitePort({
    url: 'http://127.0.0.1:5173',
    host: '127.0.0.1',
    port: 5173,
    checkFrontend: async () => false,
    checkPort: async () => false,
  });

  assert.equal(isReady, false);
});

test('reports a clear error when another service owns the Vite port', async () => {
  await assert.rejects(
    inspectVitePort({
      url: 'http://127.0.0.1:5173',
      host: '127.0.0.1',
      port: 5173,
      checkFrontend: async () => false,
      checkPort: async () => true,
    }),
    /Vite address 127\.0\.0\.1:5173 is already in use/,
  );
});
