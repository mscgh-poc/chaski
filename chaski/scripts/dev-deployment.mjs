import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { rootDir } from './common.mjs';
import { withLocalIdentity } from './local-identity.mjs';
import { verifyArchive } from './verify-evidence.mjs';

const execute = promisify(execFile);
const cancellation = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => cancellation.abort());

async function lastStableCommit() {
  const file = path.join(rootDir, 'chaski/runtime/gitops/observed.jsonl');
  let stable;
  try {
    const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
    for await (const line of lines) {
      const observed = JSON.parse(line);
      if (observed.state === 'HEALTHY' && /^[a-f0-9]{40}$/.test(observed.commit))
        stable = observed.commit;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return stable;
}

async function poll() {
  await withLocalIdentity('operator', async token => {
    const base = `http://127.0.0.1:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;
    async function request(route, body, signal = AbortSignal.timeout(60_000)) {
      const response = await fetch(`${base}/${route}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
      assert(response.ok, `${route} HTTP ${response.status}`);
      return response;
    }
    const deployment = await (await request('deployments/dev/claim', {})).json();
    if (deployment.status !== 'REQUESTED') {
      console.log(deployment.status);
      return;
    }

    const { jobId, leaseToken, sha, repository } = deployment;
    assert.match(jobId, /^[a-f0-9-]{36}$/);
    assert.match(sha, /^[a-f0-9]{40}$/);
    assert.equal(repository, 'chaski-demo-items-v2');
    const report = (state, commit) =>
      request(`deployments/dev/${jobId}/status`, { leaseToken, state, commit });
    const deadline = AbortSignal.any([cancellation.signal, AbortSignal.timeout(300_000)]);
    const run = (file, args, signal = deadline) => execute(file, args, {
      cwd: rootDir, signal, windowsHide: true, maxBuffer: 1024 * 1024,
    });
    let commit;
    let stable;
    try {
      const [receiptResponse, archiveResponse] = await Promise.all([
        request(`evidence/runs/${jobId}/receipt`, undefined, deadline),
        request(`evidence/runs/${jobId}/archive`, undefined, deadline),
      ]);
      const receipt = await receiptResponse.json();
      const bytes = Buffer.from(await archiveResponse.arrayBuffer());
      const verified = verifyArchive(bytes, receipt);
      assert.equal(verified.origin, 'REAL_LOCAL');
      assert.equal(verified.runId, jobId);
      assert.equal(receipt.manifest.commitSha, sha);

      const dir = await fs.mkdtemp(path.join(rootDir, 'chaski/runtime/kind/deploy-'));
      try {
        const archive = path.join(dir, 'release.zip');
        const receiptPath = path.join(dir, 'receipt.json');
        await Promise.all([fs.writeFile(archive, bytes), fs.writeFile(receiptPath, JSON.stringify(receipt))]);
        stable = await lastStableCommit();
        await report('RECONCILING');
        const published = await run('pwsh', [
          '-NoProfile', '-File', 'chaski/scripts/kind-smoke.ps1', '-PublishDesiredState',
          '-Archive', archive, '-Receipt', receiptPath, '-Image', `chaski-local/${repository}:${sha.slice(0, 12)}`,
        ]);
        commit = published.stdout.trim().split(/\r?\n/).at(-1);
        assert.match(commit, /^[a-f0-9]{40}$/);
        const applied = await run('pwsh', [
          '-NoProfile', '-File', 'chaski/scripts/kind-reconcile.ps1', '-ExpectedCommit', commit,
        ]);
        const observed = JSON.parse(applied.stdout.trim().split(/\r?\n/).at(-1));
        assert.equal(observed.commit, commit);
        assert.equal(observed.sha, sha);
        assert.equal(observed.digest, deployment.digest);
        await report('VERIFYING');
        const { stdout } = await run('kubectl', [
          '--kubeconfig', 'chaski/runtime/kind/admin.yaml', '--context', 'kind-chaski-lab',
          'get', '--raw', '/api/v1/namespaces/chaski-dev/services/chaski-h08-smoke/proxy/health/ready',
        ]);
        assert.equal(JSON.parse(stdout).status, 'ready');
        await report('HEALTHY', commit);
        console.log(`HEALTHY ${sha} ${commit}`);
      } finally {
        await Promise.all(['release.zip', 'receipt.json'].map(file =>
          fs.unlink(path.join(dir, file)).catch(error => { if (error.code !== 'ENOENT') throw error; }),
        ));
        await fs.rmdir(dir).catch(() => {});
      }
    } catch (error) {
      if (stable && /^[a-f0-9]{40}$/.test(commit) && commit !== stable) {
        try {
          await run('pwsh', [
            '-NoProfile', '-File', 'chaski/scripts/kind-restore-dev.ps1',
            '-FailedCommit', commit, '-StableCommit', stable,
          ], AbortSignal.timeout(140_000));
          console.log(`Estado anterior restaurado: ${stable}`);
        } catch {
          console.error('La restauración de dev no pudo confirmarse.');
        }
      }
      const state = cancellation.signal.aborted ? 'CANCELLED' : 'ERROR';
      await report(state).catch(() => {});
      throw error;
    }
  });
}

do {
  try {
    await poll();
  } catch (error) {
    console.error(`Despliegue dev: ${error.code ?? error.name}`);
    if (!process.argv.includes('--watch')) process.exitCode = 1;
  }
  if (!process.argv.includes('--watch') || cancellation.signal.aborted) break;
  await sleep(45_000, undefined, { signal: cancellation.signal }).catch(() => {});
} while (!cancellation.signal.aborted);
