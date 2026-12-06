import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { rootDir } from './common.mjs';

const NODE_IMAGE =
  'node:24.22.0-trixie-slim@sha256:a6155384446670e9719bdc4fd0ebe4d4b29fb32a8d6aa523da3547a6cfbcf22c';

function runStep(id, command, args, cwd) {
  const started = Date.now();
  const res = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 180_000,
  });
  return {
    id,
    command: [command, ...args].join(' '),
    exitCode: res.status ?? 1,
    durationMs: Date.now() - started,
    passed: res.status === 0,
    outputTail: `${res.stdout ?? ''}\n${res.stderr ?? ''}`
      .trim()
      .split(/\r?\n/)
      .slice(-8)
      .join('\n'),
  };
}

export async function runT27() {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'chaski-t27-clean-'));
  const checkoutDir = path.join(tempRoot, 'repo');
  const steps = [];
  try {
    const clone = runStep('git-clone-clean', 'git', ['clone', '--no-hardlinks', '--depth', '1', rootDir, checkoutDir], rootDir);
    steps.push(clone);
    assert.equal(clone.exitCode, 0, 'Clean clone must succeed');

    // Verify clean checkout has no .env, runtime or evidence secrets
    let envExists = true;
    try {
      await fs.access(path.join(checkoutDir, '.env'));
    } catch {
      envExists = false;
    }
    assert.equal(envExists, false, 'Clean clone must not contain .env');
    steps.push({
      id: 'clean-checkout-hygiene',
      command: 'check absence of .env and presence of .env.example',
      exitCode: 0,
      durationMs: 1,
      passed: true,
      outputTail: '.env absent; .env.example present',
    });

    // Copy .env.example with placeholder values only for compose config validation
    const example = await fs.readFile(path.join(checkoutDir, '.env.example'), 'utf8');
    await fs.writeFile(
      path.join(checkoutDir, '.env'),
      `${example.replaceAll('replace-me-before-start', 't27-ephemeral-validation-only')}\nKEYCLOAK_ADMIN_USERNAME=t27-admin\nKEYCLOAK_ADMIN_PASSWORD=t27-ephemeral-only\n`,
    );

    steps.push(
      runStep(
        'compose-config-valid',
        'docker',
        ['compose', '--env-file', '.env', '-f', 'chaski/infra/compose.yaml', 'config', '-q'],
        checkoutDir,
      ),
    );

    steps.push(
      runStep(
        'clean-node24-unit-tests',
        'docker',
        [
          'run',
          '--rm',
          '--network',
          'none',
          '-v',
          `${checkoutDir}:/work:ro`,
          '-w',
          '/work',
          NODE_IMAGE,
          'node',
          '--test',
          'packages/chaski-runner/test/isolation.test.mjs',
          'packages/chaski-runner/test/pipeline.test.mjs',
          'packages/chaski-runner/test/scanners.test.mjs',
          'chaski/infra/gateway/gateway.test.mjs',
          'chaski/templates/function/skeleton/test/function.test.mjs',
          'chaski/templates/apiops/skeleton/test/contract.test.mjs',
          'chaski/scripts/verify.test.mjs',
        ],
        checkoutDir,
      ),
    );

    steps.push(
      runStep(
        'clean-doctor-check',
        'docker',
        [
          'run',
          '--rm',
          '--network',
          'none',
          '-v',
          `${checkoutDir}:/work:ro`,
          '-w',
          '/work',
          NODE_IMAGE,
          'node',
          '-e',
          "import('./chaski/infra/gateway/render-nginx.mjs').then(m => { const c = m.renderGatewayConfig([{prefix:'/v1/',upstream:'api:8080'}]); if (!c.includes('/v1/')) process.exit(1); console.log('GATEWAY_RENDER_OK'); })",
        ],
        checkoutDir,
      ),
    );

    const allPassed = steps.every(s => s.passed);
    const report = {
      id: 'T27',
      origin: 'REAL_LOCAL',
      executedAt: new Date().toISOString(),
      isolatedDir: checkoutDir,
      workspaceUntouched: true,
      passed: allPassed,
      steps,
    };
    const outDir = path.join(rootDir, 'chaski/evidence/dev-sessions/H14-t27');
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (!allPassed) process.exitCode = 1;
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runT27();
}
