/**
 * API tests: start the real Express server and call its endpoints over HTTP.
 * No real database is needed: Supabase points to an unreachable address and
 * PostgreSQL is not configured, so these tests run the same everywhere (CI or local).
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 5099;
const BASE = `http://127.0.0.1:${PORT}`;
const backendDir = fileURLToPath(new URL('..', import.meta.url));
let server;

before(async () => {
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: backendDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'test',
      SUPABASE_URL: 'http://127.0.0.1:9', // unreachable on purpose
      SUPABASE_KEY: 'test-key',
      DB_HOST: '',                         // PostgreSQL tier not configured
    },
    stdio: 'ignore',
  });

  // Wait until the server answers (max ~15 s)
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Backend server did not start');
});

after(() => server?.kill());

describe('Backend API', () => {
  test('GET /api/health returns 200 with status UP', async () => {
    const res = await fetch(`${BASE}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.environment, 'test');
    assert.ok(['CONNECTED', 'DISCONNECTED'].includes(body.database));
    assert.equal(body.postgres, 'NOT_CONFIGURED');
  });

  test('Unknown route returns 404 JSON error', async () => {
    const res = await fetch(`${BASE}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error, 'NOT_FOUND');
  });

  test('GET /api/orders without a token is rejected (401)', async () => {
    const res = await fetch(`${BASE}/api/orders`);
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error, 'UNAUTHORIZED');
  });

  test('GET /api/riders with a malformed Authorization header is rejected (401)', async () => {
    const res = await fetch(`${BASE}/api/riders`, { headers: { Authorization: 'Basic abc' } });
    assert.equal(res.status, 401);
  });

  test('Integration API without an API key is rejected (401)', async () => {
    const res = await fetch(`${BASE}/api/integrations/orders`, { method: 'POST' });
    assert.equal(res.status, 401);
  });

  test('GET /api/db/status reports NOT_CONFIGURED when no database host is set', async () => {
    const res = await fetch(`${BASE}/api/db/status`);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).postgres, 'NOT_CONFIGURED');
  });
});
