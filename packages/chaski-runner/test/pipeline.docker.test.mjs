import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_IMAGE } from '../src/isolation.mjs';
import { runPipeline } from '../src/pipeline.mjs';
import { runCommand } from '../src/process.mjs';
import { removeVolume, seedVolume } from '../src/volume.mjs';

// FIXTURE_TEST: real Docker runs over declared mutations of the trusted skeleton.
// They prove classification, not the quality of any real repository.
// Enable with CHASKI_RUNNER_DOCKER_TEST=1 (install step needs network).
const enabled = process.env.CHASKI_RUNNER_DOCKER_TEST === '1';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const skeleton = path.join(root, 'chaski/templates/microservice/skeleton');
let base;
let artifacts;

const mutations = {
  healthy: async () => {},
  'failing-test': async src =>
    fs.writeFile(path.join(src, 'test/zz-negative.test.ts'),
      "import { it, expect } from 'vitest';\nit('fixture: falla a propósito', () => { expect(1).toBe(2); });\n"),
  'zero-tests': async src => fs.rm(path.join(src, 'test'), { recursive: true }),
  'low-coverage': async src =>
    fs.appendFile(path.join(src, 'src/app.ts'), `
export function fixtureUncovered(value: number) {
  if (value > 10) return 'high';
  if (value > 5) return 'mid';
  if (value > 1) return 'low';
  if (value < -10) return 'very-negative';
  if (value < -5) return 'negative';
  if (value < 0) return 'slightly-negative';
  return 'zero';
}
`),
  'type-error': async src =>
    fs.appendFile(path.join(src, 'src/app.ts'), "\nexport const fixtureBroken: number = 'no es número';\n"),
};

async function workspaceFor(variant) {
  const dir = await fs.mkdtemp(path.join(base, `${variant}-`));
  await fs.cp(skeleton, path.join(dir, 'src'), { recursive: true });
  await mutations[variant](path.join(dir, 'src'));
  const volume = `chaski-ws-fixture-${variant}`;
  await seedVolume(volume, path.join(dir, 'src'), DEFAULT_IMAGE);
  return { dir, source: path.join(dir, 'src'), head: 'f'.repeat(40), volume };
}

const job = variant => ({
  id: `0000000${Object.keys(mutations).indexOf(variant)}-0000-4000-8000-000000000000`,
  attempt: 1,
  sha: 'f'.repeat(40),
  templateVersion: 'microservice-v1',
  repository: { name: `chaski-demo-fixture-${variant}`, cloneUrl: 'https://github.com/mscgh-poc/fixture.git' },
  limits: { cpus: 1, memoryMb: 1536, pids: 256, timeoutSeconds: 900 },
});

const run = async variant => {
  const workspace = await workspaceFor(variant);
  try {
    return await runPipeline({
    job: job(variant),
    workspace,
    image: DEFAULT_IMAGE,
    yarnPath: path.join(root, '.yarn/releases/yarn-4.13.0.cjs'),
    policyFile: path.join(root, 'chaski/policies/quality-gate.v1.json'),
    artifactsRoot: artifacts,
    });
  } finally {
    await removeVolume(workspace.volume);
  }
};

before(async () => {
  if (!enabled) return;
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'chaski-pipeline-'));
  artifacts = path.join(base, 'artifacts');
});
after(async () => {
  if (base) await fs.rm(base, { recursive: true, force: true });
});

test('healthy service passes, reports are kept and an image of the commit is built', { skip: !enabled, timeout: 900000 }, async () => {
  const result = await run('healthy');
  assert.equal(result.classification, 'PASSED', JSON.stringify(result.steps.map(s => [s.name, s.exitCode, s.outputTail.slice(-400)])));
  assert.ok(result.tests.total >= 1 && result.tests.failures === 0);
  assert.ok(result.coverage.lines >= 80 && result.coverage.branches >= 80);
  assert.match(result.policy.digest, /^sha256:[a-f0-9]{64}$/);
  assert.match(result.reports.junit.digest, /^sha256:/);
  assert.match(result.image.id, /^sha256:[a-f0-9]{64}$/);
  assert.equal(result.image.revision, 'f'.repeat(40));
  assert.deepEqual(result.steps.map(s => [s.name, s.network]), [['install', 'bridge'], ['lint', 'none'], ['build', 'none'], ['test', 'none']]);
  await runCommand('docker', ['image', 'rm', result.image.tag], {});
});

for (const [variant, expected] of [
  ['failing-test', 'TESTS_FAILED'],
  ['zero-tests', 'NO_TESTS'],
  ['low-coverage', 'COVERAGE_INSUFFICIENT'],
  ['type-error', 'LINT_FAILED'],
]) {
  test(`${variant} fails for the right reason (${expected}) and builds no image`, { skip: !enabled, timeout: 900000 }, async () => {
    const result = await run(variant);
    assert.equal(result.classification, expected, JSON.stringify({ reason: result.reason, steps: result.steps.map(s => [s.name, s.exitCode]) }));
    assert.equal(result.image, null);
  });
}
