import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containerArgs, jobTag, redact, sanitizedEnv, validateJob, DEFAULT_IMAGE } from '../src/isolation.mjs';
import { evaluateProbe } from '../src/steps.mjs';
import { loadConfig, runnerUrl, collectNativeArtifacts } from '../src/main.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const job = {
  id: '11111111-2222-3333-4444-555555555555',
  leaseToken: '66666666-7777-8888-9999-000000000000',
  sha: 'a'.repeat(40),
  type: 'pipeline.pr',
  repository: { owner: 'mscgh-poc', cloneUrl: 'https://github.com/mscgh-poc/chaski-demo-x.git' },
  limits: { cpus: 1, memoryMb: 1536, pids: 256, timeoutSeconds: 900 },
};

test('container arguments enforce isolation and limits', () => {
  const args = containerArgs({ name: 'chaski-job-11111111-1', image: DEFAULT_IMAGE, workspace: 'chaski-ws-11111111-1', limits: job.limits, command: ['node', '-v'] });
  const joined = args.join(' ');
  for (const expected of ['--network none', '--read-only', '--cap-drop ALL', '--security-opt no-new-privileges', '--user 1000:1000', '--cpus 1', '--memory 1536m', '--pids-limit 256'])
    assert.ok(joined.includes(expected), expected);
  assert.ok(!joined.includes('docker.sock'));
  assert.ok(!/--privileged|-v \/var\/run/.test(joined));
  assert.ok(DEFAULT_IMAGE.includes('@sha256:'), 'image pinned by digest');
  assert.throws(() => containerArgs({ name: 'x; rm -rf /', image: DEFAULT_IMAGE, workspace: 'chaski-ws-11111111-1', limits: job.limits, command: [] }));
  assert.throws(() => containerArgs({ name: 'chaski-job-11111111-1', image: DEFAULT_IMAGE, workspace: 'C:/Users', limits: job.limits, command: [] }));
  assert.throws(() => containerArgs({ name: 'chaski-job-11111111-1', image: DEFAULT_IMAGE, workspace: 'chaski-ws-11111111-1', limits: job.limits, command: [], env: ['GITHUB_TOKEN=x'] }));
  assert.throws(() => containerArgs({ name: 'chaski-job-11111111-1', image: DEFAULT_IMAGE, workspace: 'chaski-ws-11111111-1', limits: job.limits, command: [], network: 'host' }));
});

test('job tags are local random values, stable per job and unrelated to backend data', () => {
  const a = { id: job.id, attempt: 1 };
  const b = { id: job.id, attempt: 1 };
  assert.match(jobTag(a), /^[a-f0-9]{12}$/);
  assert.equal(jobTag(a), jobTag(a));
  assert.notEqual(jobTag(a), jobTag(b));
  assert.ok(!jobTag({ id: 'zz;rm -rf /', attempt: '1; x' }).includes(';'));
});

test('host tool environment drops platform secrets and the runner token', () => {
  const env = sanitizedEnv({
    PATH: '/bin', SYSTEMROOT: 'C:/Windows', CHASKI_RUNNER_TOKEN: 'x'.repeat(40),
    APP_CONFIG_chaski_github_token: 'ghp_x', GITHUB_TOKEN: 'y', POSTGRES_PASSWORD: 'z', KUBECONFIG: 'k', MY_API_KEY: 'k',
  });
  assert.deepEqual(Object.keys(env).sort(), ['PATH', 'SYSTEMROOT']);
});

test('jobs with free URLs, foreign owners or bad SHAs are refused', () => {
  assert.deepEqual(validateJob(job, 'mscgh-poc'), []);
  assert.ok(validateJob({ ...job, repository: { owner: 'mscgh-poc', cloneUrl: 'file:///etc' } }, 'mscgh-poc').includes('cloneUrl'));
  assert.ok(validateJob({ ...job, repository: { ...job.repository, owner: 'other' } }, 'mscgh-poc').includes('owner'));
  assert.ok(validateJob({ ...job, sha: 'main' }, 'mscgh-poc').includes('sha'));
  assert.ok(validateJob({ ...job, type: 'shell' }, 'mscgh-poc').includes('type'));
});

test('redaction removes tokens, bearer headers and configured secrets', () => {
  const out = redact(`ghp_${'a'.repeat(36)} Authorization: Bearer abc.def my-secret-value`, ['my-secret-value']);
  assert.ok(!out.includes('ghp_a') && !out.includes('abc.def') && !out.includes('my-secret-value'));
  assert.ok(redact('x'.repeat(100), [], 10).includes('truncado'));
});

test('probe evaluation fails closed on breaches or unparseable output', () => {
  const good = { uid: 1000, gid: 1000, env: ['HOME', 'PATH'], dockerSocket: false, extraMounts: [], sshKeys: [], rootWritable: false, network: 'BLOCKED', sources: true };
  assert.equal(evaluateProbe(JSON.stringify(good)).outcome, 'SUCCEEDED');
  const bad = evaluateProbe(JSON.stringify({ ...good, uid: 0, network: 'OPEN', env: ['GITHUB_TOKEN'] }));
  assert.equal(bad.outcome, 'ERROR');
  assert.match(bad.reason, /nonRoot.*networkBlocked.*noSecretEnv/);
  assert.equal(evaluateProbe('not json').outcome, 'ERROR');
});

test('config only accepts a local backend and a real token', () => {
  assert.throws(() => loadConfig({ CHASKI_RUNNER_TOKEN: 'x'.repeat(40), CHASKI_BACKEND_URL: 'https://example.com' }));
  assert.throws(() => loadConfig({ CHASKI_RUNNER_TOKEN: 'short' }));
  assert.equal(loadConfig({ CHASKI_RUNNER_TOKEN: 'x'.repeat(40) }).port, 7008);
  assert.equal(runnerUrl(7008, 'claim').href, 'http://127.0.0.1:7008/api/chaski/runner/jobs/claim');
  assert.equal(runnerUrl(7008, 'artifacts', job.id).href, `http://127.0.0.1:7008/api/chaski/runner/jobs/${job.id}/artifacts`);
  assert.equal(runnerUrl(7008, 'result', job.id).href, `http://127.0.0.1:7008/api/chaski/runner/jobs/${job.id}/result`);
  assert.throws(() => runnerUrl(7008, 'result', '../../admin'));
  assert.throws(() => runnerUrl(7008, 'delete', job.id));
});

test('collectNativeArtifacts only includes whitelisted native reports with valid sha256', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'chaski-art-'));
  try {
    await fs.writeFile(path.join(dir, 'junit.xml'), '<testsuites tests="1"/>');
    await fs.writeFile(path.join(dir, 'trivy-image.cdx.json'), '{"bomFormat":"CycloneDX"}');
    await fs.writeFile(path.join(dir, '.env'), 'SECRET=1');
    await fs.writeFile(path.join(dir, 'stdout.log'), 'raw logs');
    const collected = await collectNativeArtifacts(dir);
    assert.deepEqual(collected.map(f => f.name), ['junit.xml', 'trivy-image.cdx.json']);
    assert.match(collected[0].sha256, /^[a-f0-9]{64}$/);
    assert.equal(Buffer.from(collected[0].contentBase64, 'base64').toString('utf8'), '<testsuites tests="1"/>');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
