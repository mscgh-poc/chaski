import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { containerArgs, DEFAULT_IMAGE, sanitizedEnv } from '../src/isolation.mjs';
import { runCommand } from '../src/process.mjs';
import { evaluateProbe, ISOLATION_PROBE } from '../src/steps.mjs';
import { removeVolume, seedVolume } from '../src/volume.mjs';

// Real Docker; enabled with CHASKI_RUNNER_DOCKER_TEST=1 (needs the pinned image).
const enabled = process.env.CHASKI_RUNNER_DOCKER_TEST === '1';
const limits = { cpus: 1, memoryMb: 256, pids: 64, timeoutSeconds: 30 };

test('isolation probe holds inside a real container', { skip: !enabled }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'chaski-runner-'));
  await fs.mkdir(path.join(dir, 'src'));
  await fs.writeFile(path.join(dir, 'src', 'package.json'), '{}');
  const volume = `chaski-ws-test${process.pid}-probe`;
  await seedVolume(volume, path.join(dir, 'src'), DEFAULT_IMAGE);
  const name = `chaski-job-test${process.pid}-probe`;
  const run = await runCommand('docker', containerArgs({ name, image: DEFAULT_IMAGE, workspace: volume, limits, command: ['node', '-e', ISOLATION_PROBE] }), {
    env: sanitizedEnv({ ...process.env, GITHUB_TOKEN: 'must-not-pass' }),
    timeoutMs: 60000,
  });
  await fs.rm(dir, { recursive: true, force: true });
  await removeVolume(volume);
  assert.equal(run.exitCode, 0, run.stderr);
  const verdict = evaluateProbe(run.stdout);
  assert.equal(verdict.outcome, 'SUCCEEDED', JSON.stringify(verdict));
});

test('timeout kills the container and reports it', { skip: !enabled }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'chaski-runner-'));
  await fs.mkdir(path.join(dir, 'src'));
  const volume = `chaski-ws-test${process.pid}-sleep`;
  await seedVolume(volume, path.join(dir, 'src'), DEFAULT_IMAGE);
  const name = `chaski-job-test${process.pid}-sleep`;
  const env = sanitizedEnv(process.env);
  const run = await runCommand('docker', containerArgs({ name, image: DEFAULT_IMAGE, workspace: volume, limits, command: ['sleep', '120'] }), {
    env,
    timeoutMs: 4000,
    onTimeout: () => runCommand('docker', ['kill', name], { env, timeoutMs: 20000 }),
  });
  await fs.rm(dir, { recursive: true, force: true });
  await removeVolume(volume);
  assert.equal(run.timedOut, true);
  assert.ok(run.durationMs < 30000);
  const left = await runCommand('docker', ['ps', '-q', '--filter', `name=${name}`], { env });
  assert.equal(left.stdout.trim(), '', 'container must be gone');
});
