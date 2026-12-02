import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { createApi } from '../src/server.mjs';
import { versionPolicy } from '../scripts/version-policy.mjs';

const contract = JSON.parse(fs.readFileSync(new URL('../openapi.json', import.meta.url)));

test('HTTP real cumple el contrato y su ejemplo; ruta desconocida no responde éxito', async () => {
  const server = createApi();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(`${base}/v1/items`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/json/);
    const media = contract.paths['/v1/items'].get.responses['200'].content['application/json'];
    const body = await response.json();
    assert.deepEqual(body, media.example);
    assert.equal(media.schema.type, 'array');
    assert.deepEqual(media.schema.items.required, ['id', 'name']);
    for (const item of body) {
      assert.equal(typeof item.id, 'string');
      assert.equal(typeof item.name, 'string');
    }
    assert.equal((await fetch(`${base}/unknown`)).status, 404);
    assert.equal((await fetch(`${base}/v1/items`, { method: 'POST' })).status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('política de versión rechaza regresión y major implícito; major explícito exige revisión', () => {
  const revision = structuredClone(contract);
  assert.equal(versionPolicy(contract, revision), 'COMPARE_REQUIRED');
  revision.info.version = '0.9.0';
  assert.throws(() => versionPolicy(contract, revision), /REGRESSION/);
  revision.info.version = '2.0.0';
  assert.throws(() => versionPolicy(contract, revision), /EXPLICIT/);
  assert.throws(() => versionPolicy(contract, revision, true), /VERSIONED/);
  revision.paths = { '/v2/items': contract.paths['/v1/items'] };
  assert.equal(versionPolicy(contract, revision, true), 'NEW_MAJOR_REQUIRES_REVIEW');
  revision.info.version = 'invalid';
  assert.throws(() => versionPolicy(contract, revision, true), /INVALID/);
});
