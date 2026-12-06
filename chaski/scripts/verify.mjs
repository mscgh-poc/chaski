import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnvFile, rootDir } from './common.mjs';

const COMPOSE_BASE = [
  'compose',
  '-p',
  'chaski-local',
  '--env-file',
  '.env',
  '-f',
  'chaski/infra/compose.yaml',
];

export function evaluateChecks(checks, { requireKind = false } = {}) {
  const counts = { PASSED: 0, FAILED: 0, SKIPPED: 0, BLOCKED: 0 };
  for (const check of checks) {
    if (Object.hasOwn(counts, check.status)) counts[check.status] += 1;
    else counts.FAILED += 1;
  }
  const hasBlockedFailure = requireKind && counts.BLOCKED > 0;
  return {
    ok: counts.FAILED === 0 && !hasBlockedFailure,
    counts,
    total: checks.length,
  };
}

export function runCommandCheck({
  id,
  name,
  command,
  args = [],
  timeoutMs = 180_000,
  evidence = '',
  parseOutput,
}) {
  const started = Date.now();
  const displayCommand = [command, ...args].join(' ');
  const res = spawnSync(command, args, {
    cwd: rootDir,
    encoding: 'utf8',
    windowsHide: true,
    timeout: timeoutMs,
  });
  const durationMs = Date.now() - started;
  const exitCode = res.status ?? (res.error ? 1 : 0);
  const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim();
  let status = exitCode === 0 ? 'PASSED' : 'FAILED';
  let reason = res.error ? res.error.message : '';
  if (status === 'PASSED' && parseOutput) {
    const verdict = parseOutput(combined);
    if (verdict && verdict.ok === false) {
      status = 'FAILED';
      reason = verdict.reason || 'Validación de salida fallida.';
    }
  }
  return {
    id,
    name,
    status,
    command: displayCommand,
    exitCode,
    durationMs,
    evidence,
    reason: reason || (status === 'PASSED' ? 'OK' : `Código de salida ${exitCode}`),
    outputTail: combined.split(/\r?\n/).slice(-8).join('\n'),
  };
}

async function runHttpCheck({ id, name, url, evidence }) {
  const started = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const durationMs = Date.now() - started;
    return {
      id,
      name,
      status: res.ok ? 'PASSED' : 'FAILED',
      command: `GET ${url}`,
      exitCode: res.ok ? 0 : 1,
      durationMs,
      evidence,
      reason: `HTTP ${res.status}`,
      outputTail: '',
    };
  } catch (error) {
    return {
      id,
      name,
      status: 'FAILED',
      command: `GET ${url}`,
      exitCode: 1,
      durationMs: Date.now() - started,
      evidence,
      reason: error instanceof Error ? error.message : 'Error HTTP',
      outputTail: '',
    };
  }
}

async function checkSecretHygiene() {
  const started = Date.now();
  const envTracked = spawnSync('git', ['ls-files', '--error-unmatch', '.env'], {
    cwd: rootDir,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (envTracked.status === 0) {
    return {
      id: 'secret-hygiene',
      name: 'Higiene de secretos (.env y evidencias)',
      status: 'FAILED',
      command: 'git ls-files --error-unmatch .env + scan chaski/evidence',
      exitCode: 1,
      durationMs: Date.now() - started,
      evidence: '.env / chaski/evidence',
      reason: '.env está versionado en Git',
      outputTail: '',
    };
  }
  const findings = [];
  const pattern = /(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
  async function walk(dir) {
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (/\.(json|md|txt|log|jsonl|csv|sarif|xml)$/i.test(entry.name)) {
        const text = await fs.readFile(full, 'utf8').catch(() => '');
        if (pattern.test(text)) findings.push(path.relative(rootDir, full));
      }
    }
  }
  await walk(path.join(rootDir, 'chaski/evidence'));
  return {
    id: 'secret-hygiene',
    name: 'Higiene de secretos (.env y evidencias)',
    status: findings.length === 0 ? 'PASSED' : 'FAILED',
    command: 'git ls-files --error-unmatch .env + scan chaski/evidence',
    exitCode: findings.length === 0 ? 0 : 1,
    durationMs: Date.now() - started,
    evidence: 'chaski/evidence',
    reason:
      findings.length === 0
        ? '.env ignorado y sin patrones de secreto en evidencias'
        : `Patrones detectados en: ${findings.join(', ')}`,
    outputTail: '',
  };
}

async function checkKindCluster() {
  const kubeconfig = path.join(rootDir, 'chaski/runtime/kind/admin.yaml');
  try {
    await fs.access(kubeconfig);
  } catch {
    return {
      id: 'kind-cluster',
      name: 'Clúster kind local (H08/H09)',
      status: 'BLOCKED',
      command: 'check chaski/runtime/kind/admin.yaml',
      exitCode: null,
      durationMs: 0,
      evidence: 'chaski/runtime/kind/admin.yaml',
      reason: 'No hay kubeconfig kind-chaski-lab preparado en este host; validación kind omitida honestamente.',
      outputTail: '',
    };
  }
  return runCommandCheck({
    id: 'kind-cluster',
    name: 'Clúster kind local (H08/H09)',
    command: 'kubectl',
    args: ['--kubeconfig', kubeconfig, '--context', 'kind-chaski-lab', 'get', 'nodes'],
    evidence: 'chaski/runtime/kind/admin.yaml',
  });
}

async function main() {
  const quick = process.argv.includes('--quick');
  const requireKind = process.argv.includes('--require-kind');
  loadEnvFile({ required: false });
  const backendPort = process.env.CHASKI_BACKEND_PORT ?? '7008';
  const frontendPort = process.env.CHASKI_FRONTEND_PORT ?? '3000';

  const checks = [];

  checks.push(
    runCommandCheck({
      id: 'docker-stack',
      name: 'Servicios Docker Compose saludables',
      command: 'docker',
      args: [...COMPOSE_BASE, 'ps', '--format', 'json'],
      evidence: 'chaski/infra/compose.yaml',
      parseOutput: out => {
        const services = out
          .split(/\r?\n/)
          .map(l => {
            try {
              return JSON.parse(l);
            } catch {
              return null;
            }
          })
          .filter(Boolean);
        const required = ['postgres', 'keycloak', 'backstage'];
        const unhealthy = required.filter(
          name => !services.some(s => s.Service === name && s.State === 'running' && s.Health === 'healthy'),
        );
        return unhealthy.length
          ? { ok: false, reason: `Servicios no saludables: ${unhealthy.join(', ')}` }
          : { ok: true };
      },
    }),
  );

  checks.push(
    await runHttpCheck({
      id: 'health-backend',
      name: 'Backend health HTTP 200',
      url: `http://127.0.0.1:${backendPort}/api/chaski/health`,
      evidence: `http://127.0.0.1:${backendPort}/api/chaski/health`,
    }),
  );
  checks.push(
    await runHttpCheck({
      id: 'health-frontend',
      name: 'Frontend portal HTTP 200',
      url: `http://127.0.0.1:${frontendPort}`,
      evidence: `http://127.0.0.1:${frontendPort}`,
    }),
  );

  checks.push(
    runCommandCheck({
      id: 'tsc',
      name: 'TypeScript check (tsc --noEmit)',
      command: 'docker',
      args: [...COMPOSE_BASE, 'exec', '-T', '-e', 'CI=true', 'backstage', 'node', '.yarn/releases/yarn-4.13.0.cjs', 'tsc', '--noEmit'],
      evidence: 'tsconfig.json',
    }),
  );

  checks.push(
    runCommandCheck({
      id: 'backend-tests',
      name: 'Suite backend Chaski (SQLite/unit)',
      command: 'docker',
      args: [
        ...COMPOSE_BASE,
        'exec',
        '-T',
        '-e',
        'CI=true',
        'backstage',
        'node',
        '.yarn/releases/yarn-4.13.0.cjs',
        '--cwd',
        'plugins/chaski-backend',
        'backstage-cli',
        'package',
        'test',
        '--runInBand',
        '--watch=false',
      ],
      evidence: 'plugins/chaski-backend/src/*.test.ts',
    }),
  );

  checks.push(
    runCommandCheck({
      id: 'backend-pg-tests',
      name: 'Concurrencia PostgreSQL real (engine.pg.test.ts)',
      command: 'docker',
      args: [
        ...COMPOSE_BASE,
        'exec',
        '-T',
        '-e',
        'CI=true',
        'backstage',
        'sh',
        '-c',
        'CHASKI_TEST_PG_URL="postgres://$POSTGRES_USER:$POSTGRES_PASSWORD@postgres:5432/$POSTGRES_DB" node .yarn/releases/yarn-4.13.0.cjs --cwd plugins/chaski-backend backstage-cli package test --runInBand --watch=false --runTestsByPath src/engine.pg.test.ts',
      ],
      evidence: 'plugins/chaski-backend/src/engine.pg.test.ts',
    }),
  );

  checks.push(
    runCommandCheck({
      id: 'frontend-chaski-tests',
      name: 'Suite frontend plugin Chaski',
      command: 'docker',
      args: [
        ...COMPOSE_BASE,
        'exec',
        '-T',
        '-e',
        'CI=true',
        'backstage',
        'node',
        '.yarn/releases/yarn-4.13.0.cjs',
        '--cwd',
        'plugins/chaski',
        'backstage-cli',
        'package',
        'test',
        '--watch=false',
      ],
      evidence: 'plugins/chaski/src/**/*.test.ts*',
    }),
  );

  checks.push(
    runCommandCheck({
      id: 'frontend-app-tests',
      name: 'Suite app Backstage',
      command: 'docker',
      args: [
        ...COMPOSE_BASE,
        'exec',
        '-T',
        '-e',
        'CI=true',
        'backstage',
        'node',
        '.yarn/releases/yarn-4.13.0.cjs',
        '--cwd',
        'packages/app',
        'backstage-cli',
        'package',
        'test',
        '--watch=false',
      ],
      evidence: 'packages/app/src/App.test.tsx',
    }),
  );

  checks.push(
    runCommandCheck({
      id: 'node-unit-tests',
      name: 'Pruebas Node runner, gateway, function y verify',
      command: 'docker',
      args: [
        ...COMPOSE_BASE,
        'exec',
        '-T',
        '-e',
        'CI=true',
        'backstage',
        'node',
        '--test',
        'packages/chaski-runner/test/isolation.test.mjs',
        'packages/chaski-runner/test/pipeline.test.mjs',
        'packages/chaski-runner/test/scanners.test.mjs',
        'chaski/infra/gateway/gateway.test.mjs',
        'chaski/templates/function/skeleton/test/function.test.mjs',
        'chaski/scripts/verify.test.mjs',
      ],
      evidence: 'packages/chaski-runner/test + chaski/infra/gateway + function + verify',
    }),
  );

  const smokes = [
    { id: 'iac-policy-smoke', name: 'H11.3 Conftest/OPA smoke', file: 'chaski/scripts/iac-policy-smoke.ps1', evidence: 'chaski/policies/iac/workload.rego' },
    { id: 'function-smoke', name: 'H12.1 Function + Azurite smoke', file: 'chaski/scripts/function-smoke.ps1', evidence: 'chaski/templates/function/skeleton' },
    { id: 'apiops-smoke', name: 'H12.2 APIOps Spectral/oasdiff smoke', file: 'chaski/scripts/apiops-smoke.ps1', evidence: 'chaski/evidence/dev-sessions/H12.2/checks.json' },
    { id: 'gateway-smoke', name: 'H12.3 Nginx Gateway HTTP + rollback smoke', file: 'chaski/scripts/gateway-smoke.ps1', evidence: 'chaski/infra/gateway/render-nginx.mjs' },
  ];

  for (const smoke of smokes) {
    if (quick) {
      checks.push({
        id: smoke.id,
        name: smoke.name,
        status: 'SKIPPED',
        command: `powershell -NoProfile -File ${smoke.file}`,
        exitCode: null,
        durationMs: 0,
        evidence: smoke.evidence,
        reason: 'Omitido explícitamente por --quick',
        outputTail: '',
      });
    } else {
      checks.push(
        runCommandCheck({
          id: smoke.id,
          name: smoke.name,
          command: 'powershell',
          args: ['-NoProfile', '-File', smoke.file],
          evidence: smoke.evidence,
        }),
      );
    }
  }

  checks.push(await checkKindCluster());
  checks.push(await checkSecretHygiene());

  const gitHead = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: rootDir,
    encoding: 'utf8',
    windowsHide: true,
  });
  const summary = evaluateChecks(checks, { requireKind });
  const report = {
    origin: 'REAL_LOCAL',
    generatedAt: new Date().toISOString(),
    commit: (gitHead.stdout ?? '').trim() || 'unknown',
    mode: quick ? 'quick' : 'full',
    ...summary,
    checks,
  };

  const outDir = path.join(rootDir, 'chaski/evidence/dev-sessions/H14-verify');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

  for (const c of checks) {
    console.log(`[${c.status}] ${c.id}: ${c.name} (${c.reason})`);
  }
  console.log(
    `Resumen chaski:verify -> PASSED:${summary.counts.PASSED} FAILED:${summary.counts.FAILED} SKIPPED:${summary.counts.SKIPPED} BLOCKED:${summary.counts.BLOCKED} (ok=${summary.ok})`,
  );
  process.exitCode = summary.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
