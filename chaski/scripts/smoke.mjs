import assert from 'node:assert/strict';
import { loadEnvFile, readEnvFile } from './common.mjs';

loadEnvFile({ required: true });
const frontend = `http://localhost:${process.env.CHASKI_FRONTEND_PORT}`;
const backend = `http://127.0.0.1:${process.env.CHASKI_BACKEND_PORT}`;
const response = await fetch(frontend);
assert(response.ok);
const html = await response.text();
assert(html.includes('<title>Chaski</title>'));
for (const [key, value] of Object.entries(readEnvFile())) {
  if (/PASSWORD|SECRET|TOKEN/.test(key) && value)
    assert(!html.includes(value), 'Frontend must not contain secrets');
}
console.log('[OK] frontend Chaski sin secretos de .env');
for (const endpoint of ['health', 'capabilities']) {
  const result = await fetch(`${backend}/api/chaski/${endpoint}`);
  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.service, 'chaski');
  assert(['ok', 'ready'].includes(body.status));
  console.log(`[OK] API ${endpoint}`);
}
await import('./identity-smoke.mjs');
