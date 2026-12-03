#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { containerArgs, DEFAULT_IMAGE, jobTag, redact, sanitizedEnv, validateJob } from './isolation.mjs';
import { runCommand } from './process.mjs';
import { prepareWorkspace, removeWorkspace } from './workspace.mjs';
import { evaluateProbe, ISOLATION_PROBE } from './steps.mjs';
import { OUTCOME, runPipeline } from './pipeline.mjs';
import { removeVolume, seedVolume, volumeName } from './volume.mjs';
import { loadPolicy } from './pipeline.mjs';
import { runScanners } from './scanners.mjs';

export const VERSION = '0.3.0-h06.3';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export function loadConfig(env = process.env) {
  const backendUrl = env.CHASKI_BACKEND_URL ?? 'http://127.0.0.1:7008';
  const url = new URL(backendUrl);
  // The runner talks only to the local backend: fixed loopback host, numeric port.
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    throw new Error('CHASKI_BACKEND_URL debe ser local.');
  const port = Number.parseInt(url.port || '7008', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('Puerto del backend inválido.');
  const token = env.CHASKI_RUNNER_TOKEN ?? '';
  if (token.length < 32) throw new Error('Falta CHASKI_RUNNER_TOKEN (>= 32 caracteres).');
  return {
    port,
    token,
    id: env.CHASKI_RUNNER_ID ?? `runner-${os.hostname().toLowerCase().replace(/[^a-z0-9-]/g, '-')}`.slice(0, 64),
    image: env.CHASKI_RUNNER_IMAGE ?? DEFAULT_IMAGE,
    allowedOwner: env.CHASKI_RUNNER_OWNER ?? 'mscgh-poc',
    workRoot: env.CHASKI_RUNNER_WORKDIR ?? path.join(ROOT, 'chaski/runtime/runner'),
    artifactsRoot: path.join(ROOT, 'chaski/runtime/artifacts'),
    yarnPath: path.join(ROOT, '.yarn/releases/yarn-4.13.0.cjs'),
    policyFile: path.join(ROOT, 'chaski/policies/quality-gate.v1.json'),
    keepWorkspace: env.CHASKI_RUNNER_KEEP === '1',
    pollMs: 5000,
  };
}

// Closed set of backend routes; ids are UUIDs and are URL-encoded at the sink.
const UUID = /^[a-f0-9-]{36}$/;
export const RUNNER_ARTIFACT_WHITELIST = new Set([
  'junit.xml',
  'coverage-summary.json',
  'semgrep.json',
  'semgrep.sarif',
  'trivy-fs.json',
  'trivy-fs.cdx.json',
  'trivy-fs.sarif',
  'trivy-image.json',
  'trivy-image.cdx.json',
  'trivy-image.sarif',
  'gitleaks.json',
  'gitleaks.sarif',
  'findings.source.json',
  'findings.image.json',
]);
const MAX_ARTIFACT_BYTES = 512 * 1024;
const MAX_TOTAL_ARTIFACT_BYTES = 2 * 1024 * 1024;

export function runnerUrl(port, action, jobId) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Puerto inválido.');
  const base = new URL(`http://127.0.0.1:${port}/api/chaski/runner/jobs/`);
  if (action === 'claim') return new URL('claim', base);
  if (!['heartbeat', 'result', 'artifacts'].includes(action) || !UUID.test(String(jobId)))
    throw new Error('Ruta del runner no permitida.');
  return new URL(`${encodeURIComponent(jobId)}/${action}`, base);
}

export async function collectNativeArtifacts(artifactsDir) {
  const files = [];
  let totalBytes = 0;
  const baseDir = path.resolve(artifactsDir);
  const dirs = [baseDir, path.resolve(baseDir, 'scans')];
  const allowedNames = [...RUNNER_ARTIFACT_WHITELIST].sort((a, b) => a.localeCompare(b));
  for (const dir of dirs) {
    for (const name of allowedNames) {
      const candidate = path.resolve(dir, name);
      if (!candidate.startsWith(`${dir}${path.sep}`)) continue;
      let stat;
      try {
        stat = await fs.lstat(candidate);
      } catch {
        continue;
      }
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      const data = await fs.readFile(candidate);
      if (data.length > MAX_ARTIFACT_BYTES || totalBytes + data.length > MAX_TOTAL_ARTIFACT_BYTES) continue;
      totalBytes += data.length;
      files.push({
        name,
        sha256: createHash('sha256').update(data).digest('hex'),
        contentBase64: data.toString('base64'),
      });
    }
  }
  return files;
}

async function api(config, action, jobId, body) {
  const response = await fetch(runnerUrl(config.port, action, jobId), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.token}`,
      'x-chaski-runner': config.id,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 204) return undefined;
  const value = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Backend HTTP ${response.status} ${value.code ?? ''}`.trim());
    error.status = response.status;
    throw error;
  }
  return value;
}

const log = (config, message, extra = {}) =>
  console.log(JSON.stringify({ at: new Date().toISOString(), runner: config.id, message, ...extra }));

export async function executeJob(config, job) {
  const problems = validateJob(job, config.allowedOwner);
  if (!/^[a-z0-9.-]{1,50}$/.test(job.templateVersion ?? '')) problems.push('templateVersion');
  if (problems.length) return { outcome: 'ERROR', result: { reason: 'INVALID_JOB', problems } };
  const name = `chaski-job-${jobTag(job)}`;
  const docker = sanitizedEnv(process.env);
  let current = name;
  const kill = () => runCommand('docker', ['kill', '--', current], { env: docker, timeoutMs: 20000 });
  let cancelled = false;
  let leaseLost = false;
  const heartbeat = setInterval(async () => {
    try {
      const beat = await api(config, 'heartbeat', job.id, { leaseToken: job.leaseToken });
      if (beat?.cancel && !cancelled) {
        cancelled = true;
        log(config, 'cancelación recibida', { job: job.id });
        await kill();
      }
    } catch (error) {
      if (error.status === 409) {
        leaseLost = true;
        await kill();
      }
    }
  }, 10000);
  let workspace;
  const started = new Date().toISOString();
  try {
    workspace = await prepareWorkspace(config.workRoot, job);
    workspace.volume = volumeName(job);
    await seedVolume(workspace.volume, workspace.source, config.image);
    const run = await runCommand(
      'docker',
      containerArgs({
        name,
        image: config.image,
        workspace: workspace.volume,
        limits: job.limits,
        command: ['node', '-e', ISOLATION_PROBE],
      }),
      { env: docker, timeoutMs: job.limits.timeoutSeconds * 1000, onTimeout: kill },
    );
    const base = {
      step: 'isolation-probe',
      image: config.image,
      startedAt: started,
      finishedAt: new Date().toISOString(),
      checkout: { sha: workspace.head, steps: workspace.steps },
      container: { name, exitCode: run.exitCode, durationMs: run.durationMs, limits: job.limits, network: 'none' },
      stderr: redact(run.stderr, [config.token], 4096),
      qualityGate: 'NOT_EVALUATED',
    };
    if (cancelled) return { outcome: 'CANCELLED', result: { ...base, reason: 'CANCELLED_BY_BACKEND' } };
    if (run.timedOut) return { outcome: 'TIMEOUT', result: { ...base, reason: 'TIMEOUT' } };
    if (run.exitCode !== 0) return { outcome: 'ERROR', result: { ...base, reason: 'CONTAINER_FAILED' } };
    const probe = evaluateProbe(run.stdout);
    if (probe.outcome !== 'SUCCEEDED' || job.steps === 'probe')
      return { outcome: probe.outcome, result: { ...base, ...probe } };
    // H06.3: scanners see the pristine checkout, before dependencies or builds exist.
    const { policy } = await loadPolicy(config.policyFile);
    const scanBase = {
      job,
      workspace,
      policy,
      policyDir: path.dirname(config.policyFile),
      artifactsRoot: config.artifactsRoot,
      helperImage: config.image,
      secrets: [config.token],
    };
    const sourceScans = await runScanners({ ...scanBase, phase: 'source' });
    const pipeline = await runPipeline({
      job,
      workspace,
      image: config.image,
      yarnPath: config.yarnPath,
      policyFile: config.policyFile,
      artifactsRoot: config.artifactsRoot,
      onContainer: c => (current = c),
      secrets: [config.token],
    });
    const imageScans = pipeline.image?.id
      ? await runScanners({ ...scanBase, phase: 'image', imageTag: pipeline.image.tag })
      : null;
    const isolation = { reason: probe.reason, checks: probe.checks };
    const scans = { source: sourceScans, image: imageScans };
    const result = { ...base, step: 'pipeline', isolation, ...pipeline, scans, finishedAt: new Date().toISOString() };
    if (cancelled) return { outcome: 'CANCELLED', result: { ...result, reason: 'CANCELLED_BY_BACKEND' } };
    // A missing or broken scanner is never green; findings are judged by the gate (H06.4).
    const scannerError = sourceScans.status !== 'OK' || (imageScans && imageScans.status !== 'OK');
    const outcome = OUTCOME[pipeline.classification] ?? 'ERROR';
    return { outcome: scannerError && outcome !== 'TIMEOUT' ? 'ERROR' : outcome, result: scannerError ? { ...result, scannerError: true } : result };
  } catch (error) {
    return {
      outcome: 'ERROR',
      result: { reason: error.code ?? 'RUNNER_ERROR', message: redact(error.message, [config.token], 512), steps: error.steps },
    };
  } finally {
    clearInterval(heartbeat);
    if (workspace?.volume && !config.keepWorkspace) await removeVolume(workspace.volume).catch(() => undefined);
    if (workspace && !config.keepWorkspace) await removeWorkspace(workspace.dir).catch(() => undefined);
    if (leaseLost) log(config, 'lease perdido; el backend rechazará este resultado', { job: job.id });
  }
}

export async function runOnce(config) {
  const job = await api(config, 'claim', undefined, { capabilities: ['build'], version: VERSION });
  if (!job) return undefined;
  log(config, 'job reclamado', { job: job.id, attempt: job.attempt, sha: job.sha, type: job.type });
  const { outcome, result } = await executeJob(config, job);
  const artifactsDir = path.join(config.artifactsRoot, jobTag(job));
  const nativeArtifacts = await collectNativeArtifacts(artifactsDir);
  if (nativeArtifacts.length > 0) {
    try {
      await api(config, 'artifacts', job.id, { leaseToken: job.leaseToken, files: nativeArtifacts });
      log(config, 'artefactos nativos subidos', { job: job.id, count: nativeArtifacts.length });
    } catch (error) {
      log(config, 'error subiendo artefactos nativos', { job: job.id, error: error.message });
    }
  }
  try {
    const saved = await api(config, 'result', job.id, { leaseToken: job.leaseToken, outcome, result });
    log(config, 'resultado registrado', { job: job.id, outcome, state: saved.state });
    return { job, outcome, state: saved.state, result };
  } catch (error) {
    log(config, 'resultado rechazado', { job: job.id, outcome, error: error.message });
    return { job, outcome, rejected: error.status, result };
  }
}

async function main() {
  const config = loadConfig();
  const once = process.argv.includes('--once');
  log(config, 'runner iniciado', { version: VERSION, image: config.image, concurrency: 1 });
  let stop = false;
  process.on('SIGINT', () => (stop = true));
  process.on('SIGTERM', () => (stop = true));
  while (!stop) {
    let handled;
    try {
      handled = await runOnce(config);
    } catch (error) {
      log(config, 'error de comunicación', { error: error.message });
    }
    if (once && handled) {
      console.log(JSON.stringify(handled.result ? { ...handled, job: { id: handled.job.id, sha: handled.job.sha } } : handled));
      return;
    }
    if (!handled) await new Promise(r => setTimeout(r, config.pollMs));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(redact(error.message));
    process.exitCode = 1;
  });
}
