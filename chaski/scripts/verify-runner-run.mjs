import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { rootDir } from './common.mjs';
import { withLocalIdentity } from './local-identity.mjs';
import { verifyArchive, verifyAudit } from './verify-evidence.mjs';

const [phase, ...subjects] = process.argv.slice(2);
assert(['before', 'after'].includes(phase) && subjects.length, 'Uso: before|after jobId@sha ...');
const directory = path.join(rootDir, 'chaski/evidence/dev-sessions/H06-H07-S025');
await fs.mkdir(directory, { recursive: true });
await withLocalIdentity('operator', async token => {
  const get = async route => {
    const response = await fetch(`http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski/${route}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200, route);
    return response;
  };
  for (const subject of subjects) {
    assert(/^[a-f0-9-]{36}@[a-f0-9]{40}$/.test(subject));
    const [job, sha] = subject.split('@');
    const base = `evidence/runs/${job}`;
    const receipt = await (await get(`${base}/receipt`)).json();
    assert.equal(receipt.manifest.commitSha, sha);
    assert.equal(receipt.manifest.runId, job);
    const bytes = Buffer.from(await (await get(`${base}/archive`)).arrayBuffer());
    const verified = verifyArchive(bytes, receipt);
    assert.equal(verified.origin, 'REAL_LOCAL');
    const altered = Buffer.from(bytes);
    altered[0] ^= 1;
    assert.throws(() => verifyArchive(altered, receipt), /ZIP hash mismatch/);
    const file = path.join(directory, job);
    if (phase === 'before') {
      await fs.writeFile(`${file}.zip`, bytes);
      await fs.writeFile(`${file}.json`, JSON.stringify(receipt));
    } else {
      assert.deepEqual(await fs.readFile(`${file}.zip`), bytes);
      assert.deepEqual(JSON.parse(await fs.readFile(`${file}.json`, 'utf8')), receipt);
    }
    console.log(JSON.stringify({ phase, job, sha, files: verified.files, zipHash: receipt.zipHash }));
  }
  const audit = verifyAudit(await (await get('evidence/audit')).json());
  console.log(JSON.stringify({ auditRecords: audit.records }));
  const base = 'metrics/export?origin=REAL_LOCAL&windowDays=7&format=';
  const snapshot = await (await get(`${base}json`)).json();
  const csv = await (await get(`${base}csv`)).text();
  const rows = csv.trim().split(/\r?\n/).slice(1);
  assert.equal(rows.length, Object.keys(snapshot.metrics).length);
  for (const row of rows) {
    const [version, origin, environment, days, metric, status, value] = row.split(',');
    assert.deepEqual([version, origin, environment, days], [
      snapshot.definitionVersion, 'REAL_LOCAL', snapshot.environment, String(snapshot.windowDays),
    ]);
    assert.equal(status, snapshot.metrics[metric].status);
    assert.equal(value, String(snapshot.metrics[metric].value ?? 'NO_DATA'));
  }
  console.log(JSON.stringify({ metrics: rows.length, pipelineMedianSeconds: snapshot.auxiliary.pipelineMedianSeconds }));
});
