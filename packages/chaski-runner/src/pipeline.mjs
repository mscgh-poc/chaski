import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { containerArgs, redact, sanitizedEnv } from './isolation.mjs';
import { runCommand } from './process.mjs';
import { copyOut } from './volume.mjs';

/** Versioned policy lives in Chaski, never in the service repository. */
export async function loadPolicy(file) {
  const bytes = await fs.readFile(file);
  const policy = JSON.parse(bytes.toString('utf8'));
  const digest = `sha256:${createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g, '\n')).digest('hex')}`;
  return { policy, digest, file: path.basename(file) };
}

const sha256File = async file =>
  `sha256:${createHash('sha256').update(await fs.readFile(file)).digest('hex')}`;

/** Totals from a JUnit XML report (vitest writes a <testsuites> root). */
export function parseJunit(xml) {
  const root = /<testsuites\b([^>]*)>/.exec(xml) ?? /<testsuite\b([^>]*)>/.exec(xml);
  if (!root) return undefined;
  const attr = name => {
    const m = new RegExp(`\\b${name}="(\\d+)"`).exec(root[1]);
    return m ? Number(m[1]) : 0;
  };
  if (!/\btests="\d+"/.test(root[1])) return undefined;
  return { total: attr('tests'), failures: attr('failures'), errors: attr('errors'), skipped: attr('skipped') };
}

export function parseCoverage(json) {
  const total = JSON.parse(json)?.total;
  if (!total?.lines || !total?.branches) return undefined;
  const pct = k => (Number.isFinite(total[k]?.pct) ? total[k].pct : null);
  return { lines: pct('lines'), branches: pct('branches'), functions: pct('functions'), statements: pct('statements') };
}

/**
 * Classifies the run from step results and parsed reports. Missing or unparseable
 * required reports are TECHNICAL_ERROR, never "0 findings" or a pass.
 */
export function classify({ steps, tests, coverage, policy }) {
  const step = name => steps.find(s => s.name === name);
  for (const s of steps) if (s.timedOut) return { classification: 'TIMEOUT', reason: `${s.name} excedió su tiempo` };
  // 1/2 are tool findings; anything else (126/127/128, signals) is infrastructure.
  for (const name of ['lint', 'build', 'test']) {
    const s = step(name);
    if (s && s.exitCode !== 0 && ![1, 2].includes(s.exitCode))
      return { classification: 'TECHNICAL_ERROR', reason: `${name} terminó con código ${s.exitCode}` };
  }
  const install = step('install');
  if (install && install.exitCode !== 0) return { classification: 'TECHNICAL_ERROR', reason: 'La instalación con lockfile inmutable falló' };
  if (step('lint')?.exitCode !== 0) return { classification: 'LINT_FAILED', reason: 'Errores de lint/tipos' };
  if (step('build')?.exitCode !== 0) return { classification: 'BUILD_FAILED', reason: 'La compilación falló' };
  const test = step('test');
  if (!test) return { classification: 'TECHNICAL_ERROR', reason: 'No se ejecutaron pruebas' };
  if (/No test files found/i.test(test.output ?? '') || tests?.total === 0)
    return { classification: 'NO_TESTS', reason: 'Cero pruebas no cuenta como éxito' };
  if (!tests) return { classification: 'TECHNICAL_ERROR', reason: 'Reporte JUnit ausente o inválido' };
  if (tests.failures + tests.errors > policy.tests.failuresAllowed)
    return { classification: 'TESTS_FAILED', reason: `${tests.failures + tests.errors} pruebas fallidas` };
  if (tests.total - tests.skipped < policy.tests.minimum)
    return { classification: 'NO_TESTS', reason: 'Ninguna prueba ejecutada' };
  if (!coverage || coverage.lines === null || coverage.branches === null)
    return { classification: 'TECHNICAL_ERROR', reason: 'Reporte de cobertura ausente o inválido' };
  if (coverage.lines < policy.coverage.lines || coverage.branches < policy.coverage.branches)
    return {
      classification: 'COVERAGE_INSUFFICIENT',
      reason: `Cobertura líneas ${coverage.lines}% / ramas ${coverage.branches}%; mínimo ${policy.coverage.lines}%/${policy.coverage.branches}%`,
    };
  if (test.exitCode !== 0) return { classification: 'TECHNICAL_ERROR', reason: 'El comando de pruebas terminó con error sin fallos reportados' };
  return { classification: 'PASSED', reason: 'Lint, build y pruebas aprobados' };
}

export const OUTCOME = {
  PASSED: 'SUCCEEDED',
  LINT_FAILED: 'FAILED',
  BUILD_FAILED: 'FAILED',
  TESTS_FAILED: 'FAILED',
  NO_TESTS: 'FAILED',
  COVERAGE_INSUFFICIENT: 'FAILED',
  TECHNICAL_ERROR: 'ERROR',
  TIMEOUT: 'TIMEOUT',
};

/**
 * Runs the template's allowed commands, each in its own isolated container. Only
 * `install` has network (lifecycle scripts disabled); later steps run offline.
 */
export async function runPipeline({ job, workspace, image, yarnPath, policyFile, artifactsRoot, onContainer, secrets = [] }) {
  const { policy, digest } = await loadPolicy(policyFile);
  const template = policy.templates[job.templateVersion];
  if (!template) return { classification: 'TECHNICAL_ERROR', reason: `Plantilla no permitida: ${job.templateVersion}`, steps: [] };
  const env = sanitizedEnv(process.env);
  const reports = path.join(workspace.dir, 'reports');
  await fs.rm(reports, { recursive: true, force: true });
  const steps = [];
  const yarnEnv = [
    'YARN_ENABLE_GLOBAL_CACHE=false', 'YARN_CACHE_FOLDER=/workspace/.yarn-cache',
    'YARN_ENABLE_TELEMETRY=0', 'YARN_IGNORE_PATH=1', 'YARN_ENABLE_SCRIPTS=false',
    'YARN_ENABLE_PROGRESS_BARS=false', 'YARN_ENABLE_INLINE_BUILDS=false',
  ];
  const run = async (name, args, { network = 'none', timeoutSeconds }) => {
    const container = `chaski-job-${job.id.slice(0, 8)}-${job.attempt}-${name}`;
    onContainer?.(container);
    const dockerArgs = containerArgs({
      name: container,
      image,
      workspace: workspace.volume,
      limits: job.limits,
      network,
      command: ['node', '/opt/chaski/yarn.cjs', ...args],
      readOnlyMounts: [{ source: yarnPath, target: '/opt/chaski/yarn.cjs' }],
      env: yarnEnv,
    });
    const kill = () => runCommand('docker', ['kill', container], { env, timeoutMs: 20000 });
    const result = await runCommand('docker', dockerArgs, { env, timeoutMs: timeoutSeconds * 1000, onTimeout: kill });
    const output = `${result.stdout}\n${result.stderr}`;
    const entry = {
      name,
      command: ['yarn', ...args].join(' '),
      network,
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      durationMs: result.durationMs,
      output: redact(output.slice(-6000), secrets, 6000),
    };
    steps.push(entry);
    return entry;
  };
  const ok = s => s.exitCode === 0 && !s.timedOut;
  if (ok(await run('install', template.install, { network: 'bridge', timeoutSeconds: policy.timeouts.installSeconds }))) {
    const lint = await run('lint', template.lint, { timeoutSeconds: policy.timeouts.stepSeconds });
    if (ok(lint)) {
      const build = await run('build', template.build, { timeoutSeconds: policy.timeouts.stepSeconds });
      if (ok(build)) await run('test', template.test, { timeoutSeconds: policy.timeouts.stepSeconds });
    }
  }
  // Reports come out of the job volume into the trusted host workspace.
  await copyOut(workspace.volume, '/workspace/reports', reports, image);
  let tests;
  let coverage;
  const files = {};
  const junit = path.join(reports, 'junit.xml');
  const summary = path.join(reports, 'coverage', 'coverage-summary.json');
  try {
    tests = parseJunit(await fs.readFile(junit, 'utf8'));
  } catch { /* missing report is classified below */ }
  try {
    coverage = parseCoverage(await fs.readFile(summary, 'utf8'));
  } catch { /* idem */ }
  const verdict = classify({ steps, tests, coverage, policy });
  // Keep reports beyond the ephemeral workspace, with checksums for later evidence (H07).
  const keep = path.join(artifactsRoot, `${job.id}-${job.attempt}`);
  await fs.mkdir(keep, { recursive: true });
  for (const [label, file] of [['junit', junit], ['coverageSummary', summary]]) {
    try {
      const target = path.join(keep, path.basename(file));
      await fs.copyFile(file, target);
      files[label] = { file: path.relative(artifactsRoot, target).replace(/\\/g, '/'), digest: await sha256File(target) };
    } catch { /* absent */ }
  }
  let imageResult;
  if (verdict.classification === 'PASSED') imageResult = await buildImage({ job, workspace, env, timeoutSeconds: policy.timeouts.imageSeconds });
  const final =
    imageResult && !imageResult.id
      ? { classification: 'TECHNICAL_ERROR', reason: 'No se pudo construir la imagen del commit' }
      : verdict;
  return {
    ...final,
    templateVersion: job.templateVersion,
    policy: { id: policy.id, version: policy.version, digest },
    steps: steps.map(({ output, ...s }) => ({ ...s, outputTail: output })),
    tests: tests ?? null,
    coverage: coverage ?? null,
    reports: files,
    image: imageResult ?? null,
  };
}

/** Image of the exact checked-out commit, built by the host runner (not the job). */
async function buildImage({ job, workspace, env, timeoutSeconds }) {
  const tag = `chaski-local/${job.repository.name}:${job.sha.slice(0, 12)}`;
  const started = Date.now();
  const build = await runCommand(
    'docker',
    ['build', '--quiet', '--pull=false', '--label', `org.opencontainers.image.revision=${job.sha}`,
      '--label', `org.opencontainers.image.source=${job.repository.cloneUrl}`, '--label', `chaski.job=${job.id}`,
      '--tag', tag, workspace.source],
    { env, timeoutMs: timeoutSeconds * 1000 },
  );
  if (build.exitCode !== 0) return { tag, id: null, exitCode: build.exitCode, timedOut: build.timedOut, durationMs: Date.now() - started, error: redact(build.stderr.slice(-2000)) };
  const inspect = await runCommand('docker', ['image', 'inspect', '--format', '{{.Id}}|{{index .Config.Labels "org.opencontainers.image.revision"}}', tag], { env });
  const [id, revision] = inspect.stdout.trim().split('|');
  return { tag, id: /^sha256:[a-f0-9]{64}$/.test(id) && revision === job.sha ? id : null, revision, durationMs: Date.now() - started };
}
