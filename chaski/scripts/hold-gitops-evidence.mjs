import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { withLocalIdentity } from './local-identity.mjs';

const [file] = process.argv.slice(2);
const expected = JSON.parse(await fs.readFile(file, 'utf8'));
const { runId, commitSha } = expected.manifest;
assert.match(runId, /^[a-f0-9-]{36}$/);
assert.match(commitSha, /^[a-f0-9]{40}$/);
await withLocalIdentity('operator', async token => {
  const root = `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski/evidence/runs/${runId}`;
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const receipt = await fetch(`${root}/receipt`, { headers });
  assert.equal(receipt.status, 200, 'El recibo debe existir en el backend local');
  const actual = await receipt.json();
  assert.equal(actual.origin, 'REAL_LOCAL');
  assert.equal(actual.manifest.commitSha, commitSha);
  assert.equal(actual.manifest.runId, runId);
  assert.equal(actual.manifestHash, expected.manifestHash);
  assert.equal(actual.zipHash, expected.zipHash);
  const hold = await fetch(`${root}/hold`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ reason: `local-release:chaski-dev:chaski-h08-smoke:${commitSha}` }),
  });
  assert.equal(hold.status, 200);
  assert.deepEqual(await hold.json(), { protected: true });
});
