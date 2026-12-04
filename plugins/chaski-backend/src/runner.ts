import { createHash, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Knex } from 'knex';
import { BootstrapError } from './bootstrap';
import { claimWork, heartbeatWork, lockRow, RUNNER_BUILD } from './engine';
import {
  evaluateAndPublishQualityGate,
  sealRunnerEvidence,
} from './evidenceExport';
import type { GithubSettings } from './github';
import { GithubClient } from './publish';

export type RunnerSettings = {
  enabled: boolean;
  token?: string;
  /** Capabilities the backend is willing to hand to runners. */
  capabilities?: string[];
};

/** Fixed execution limits; runners cannot widen them (H06.1). */
export const RUNNER_LIMITS = {
  cpus: 1,
  memoryMb: 1536,
  pids: 256,
  timeoutSeconds: 900,
  leaseMs: 30000,
};
const OUTCOMES = ['SUCCEEDED', 'FAILED', 'ERROR', 'TIMEOUT', 'CANCELLED'];
const sha256 = (value: string) => createHash('sha256').update(value).digest();
const sha256Hex = (value: Buffer) =>
  createHash('sha256').update(value).digest('hex');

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

export async function stageRunnerArtifacts(
  database: Knex,
  evidenceRoot: string | undefined,
  id: string,
  token: string,
  body: any,
  now = Date.now(),
) {
  if (!/^[a-f0-9-]{36}$/.test(id) || typeof token !== 'string')
    throw new BootstrapError(404, 'NOT_FOUND', 'Job no encontrado.');
  if (!evidenceRoot)
    throw new BootstrapError(
      503,
      'EVIDENCE_DISABLED',
      'Almacenamiento de evidencia no configurado.',
    );
  const job = await database('engine_job')
    .where({ id, lease_token: token, state: 'RUNNING' })
    .first();
  if (!job || Number(job.lease_until) <= now)
    throw new BootstrapError(
      409,
      'STALE_LEASE',
      'Lease vencido o sustituido.',
    );
  if (!Array.isArray(body?.files) || body.files.length === 0 || body.files.length > 20)
    throw new BootstrapError(400, 'INVALID_ARTIFACTS', 'Lista de artefactos inválida.');
  const verified: Array<{ name: string; bytes: Buffer; sha256: string }> = [];
  let totalBytes = 0;
  for (const item of body.files) {
    if (
      typeof item?.name !== 'string' ||
      !RUNNER_ARTIFACT_WHITELIST.has(item.name) ||
      typeof item?.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(item.sha256) ||
      typeof item?.contentBase64 !== 'string'
    )
      throw new BootstrapError(400, 'INVALID_ARTIFACT', 'Artefacto no permitido o formato inválido.');
    const bytes = Buffer.from(item.contentBase64, 'base64');
    if (bytes.length > MAX_ARTIFACT_BYTES || totalBytes + bytes.length > MAX_TOTAL_ARTIFACT_BYTES)
      throw new BootstrapError(413, 'ARTIFACT_TOO_LARGE', 'Artefacto excede límite de tamaño.');
    if (sha256Hex(bytes) !== item.sha256)
      throw new BootstrapError(400, 'ARTIFACT_HASH_MISMATCH', 'Hash de artefacto no coincide.');
    totalBytes += bytes.length;
    verified.push({ name: item.name, bytes, sha256: item.sha256 });
  }
  const stageDir = path.join(evidenceRoot, '.staging', id);
  await fs.mkdir(stageDir, { recursive: true });
  for (const file of verified) {
    await fs.writeFile(path.join(stageDir, file.name), file.bytes);
  }
  return {
    jobId: id,
    staged: verified.map(f => ({ name: f.name, bytes: f.bytes.length, sha256: f.sha256 })),
  };
}

/** Runner-to-backend authentication, independent of user identities and of the GitHub PAT. */
export function authenticateRunner(
  settings: RunnerSettings,
  authorization: string | undefined,
  runnerId: string | undefined,
) {
  if (!settings.enabled || !settings.token || settings.token.length < 32)
    throw new BootstrapError(503, 'RUNNER_DISABLED', 'Runner no configurado.');
  const presented = /^Bearer (.+)$/.exec(authorization ?? '')?.[1];
  if (!presented || !timingSafeEqual(sha256(presented), sha256(settings.token)))
    throw new BootstrapError(
      401,
      'RUNNER_UNAUTHORIZED',
      'Runner no autorizado.',
    );
  if (!runnerId || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(runnerId))
    throw new BootstrapError(
      400,
      'INVALID_RUNNER',
      'Identificador de runner inválido.',
    );
  return runnerId;
}

export async function claimRunnerJob(
  database: Knex,
  settings: RunnerSettings,
  runnerId: string,
  body: any,
  now = Date.now(),
  github?: GithubSettings,
) {
  const requested: string[] = Array.isArray(body?.capabilities)
    ? body.capabilities.filter((c: unknown) => typeof c === 'string')
    : [];
  const allowed = (settings.capabilities ?? [RUNNER_BUILD]).filter(c =>
    requested.includes(c),
  );
  await database('chaski_runner')
    .insert({
      id: runnerId,
      capabilities: JSON.stringify(allowed),
      version:
        typeof body?.version === 'string' ? body.version.slice(0, 32) : null,
      first_seen_at: now,
      last_seen_at: now,
    })
    .onConflict('id')
    .merge(['capabilities', 'version', 'last_seen_at']);
  if (allowed.length === 0) return undefined;
  const lease = await claimWork(
    database,
    'engine_job',
    now,
    RUNNER_LIMITS.leaseMs,
    allowed,
  );
  if (!lease) return undefined;
  const repository = await database('bootstrap_operation')
    .where({ id: lease.repository_id, status: 'COMPLETED' })
    .first();
  await database('engine_job')
    .where({ id: lease.id, lease_token: lease.lease_token })
    .update({ runner_id: runnerId, started_at: now, heartbeat_at: now });
  if (!repository?.repo_id) {
    // A job without a managed repository is never handed out.
    await finishRunnerJob(
      database,
      lease.id,
      lease.lease_token,
      {
        outcome: 'ERROR',
        result: { reason: 'UNMANAGED_REPOSITORY' },
      },
      now,
    );
    return undefined;
  }
  let leaseUntil = Number(lease.lease_until);
  if (
    github?.enabled && github.token &&
    repository.owner === github.owner && github.repoPrefix &&
    repository.name.startsWith(github.repoPrefix) &&
    ['pipeline.pr', 'pipeline.merge'].includes(lease.type)
  ) {
    const client = new GithubClient(github.token, (input, init) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(4000) }),
    );
    const repo = `/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`;
    const commit = encodeURIComponent(lease.head_sha);
    try {
      const latest = await client.call('GET', `${repo}/commits/${commit}/status`);
      if (!latest.statuses.some((status: { context: string }) =>
        status.context === 'chaski/quality-gate',
      )) {
        await client.call('POST', `${repo}/statuses/${commit}`, {
          context: 'chaski/quality-gate',
          state: 'pending',
          description: 'H06 real local: ejecución iniciada',
        });
      }
    } catch {
      // GitHub availability must not prevent the local run from starting.
    }
    const renewedAt = Date.now();
    const renewed = await heartbeatWork(
      database, 'engine_job', lease.id, lease.lease_token, renewedAt,
    );
    if (!renewed) return undefined;
    leaseUntil = renewedAt + RUNNER_LIMITS.leaseMs;
  }
  // The runner only receives backend-validated references, never free URLs.
  return {
    id: lease.id,
    attempt: lease.attempts,
    leaseToken: lease.lease_token,
    leaseUntil,
    type: lease.type,
    capability: lease.capability,
    correlationId: lease.correlation_id,
    pullRequest: lease.pull_request,
    sha: lease.head_sha,
    templateVersion: repository.template_version,
    repository: {
      owner: repository.owner,
      name: repository.name,
      cloneUrl: `https://github.com/${repository.owner}/${repository.name}.git`,
      visibility: repository.visibility,
    },
    limits: RUNNER_LIMITS,
  };
}

export async function heartbeatRunnerJob(
  database: Knex,
  id: string,
  token: string,
  now = Date.now(),
) {
  if (!/^[a-f0-9-]{36}$/.test(id) || typeof token !== 'string')
    throw new BootstrapError(404, 'NOT_FOUND', 'Job no encontrado.');
  const renewed = await heartbeatWork(database, 'engine_job', id, token, now);
  if (!renewed)
    throw new BootstrapError(409, 'STALE_LEASE', 'Lease vencido o sustituido.');
  const job = await database('engine_job').where({ id }).first();
  return {
    leaseUntil: Number(job.lease_until),
    cancel: Boolean(job.cancel_requested),
  };
}

function validateResult(body: any) {
  if (!OUTCOMES.includes(body?.outcome))
    throw new BootstrapError(400, 'INVALID_OUTCOME', 'Resultado inválido.');
  const result = body.result ?? {};
  if (typeof result !== 'object' || Array.isArray(result))
    throw new BootstrapError(400, 'INVALID_RESULT', 'Resultado inválido.');
  const serialized = JSON.stringify(result);
  if (serialized.length > 64 * 1024)
    throw new BootstrapError(
      413,
      'RESULT_TOO_LARGE',
      'Resultado demasiado grande.',
    );
  return { outcome: body.outcome as string, serialized };
}

async function finishRunnerJob(
  database: Knex,
  id: string,
  token: string,
  body: any,
  now: number,
) {
  const { outcome, serialized } = validateResult(body);
  return database.transaction(async trx => {
    const job = await lockRow(
      trx('engine_job').where({ id, lease_token: token, state: 'RUNNING' }),
      trx,
    ).first();
    // Fencing: a late or replaced attempt cannot write a result.
    if (!job || Number(job.lease_until) <= now)
      throw new BootstrapError(
        409,
        'STALE_LEASE',
        'Lease vencido o sustituido.',
      );
    const snapshot = await trx('pull_request_snapshot')
      .where({ repository_id: job.repository_id, number: job.pull_request })
      .first();
    const current =
      snapshot &&
      (job.type === 'pipeline.merge'
        ? snapshot.state === 'merged' && snapshot.merge_sha === job.head_sha
        : snapshot.state === 'open' && snapshot.head_sha === job.head_sha);
    const state = current && !job.cancel_requested ? outcome : 'SUPERSEDED';
    await trx('engine_job')
      .where({ id })
      .update({
        state,
        lease_token: null,
        lease_until: null,
        finished_at: now,
        last_error: state === 'SUCCEEDED' ? null : state,
        result: serialized,
      });
    await trx('engine_attempt')
      .where({
        object_id: id,
        object_type: 'engine_job',
        attempt: job.attempts,
      })
      .update({ finished_at: now, outcome: state });
    return { state };
  });
}

export async function completeRunnerJob(
  database: Knex,
  id: string,
  token: string,
  body: any,
  now = Date.now(),
  evidenceRoot?: string,
  githubSettings?: GithubSettings,
) {
  if (!/^[a-f0-9-]{36}$/.test(id) || typeof token !== 'string')
    throw new BootstrapError(404, 'NOT_FOUND', 'Job no encontrado.');
  const completed = await finishRunnerJob(database, id, token, body, now);
  let evidence: string | undefined;
  let qualityGateStatus: string | undefined;
  if (completed.state !== 'SUPERSEDED' && evidenceRoot) {
    try {
      await sealRunnerEvidence(database, evidenceRoot, id, now);
      evidence = 'SEALED';
    } catch {
      // Job completion is durable; retrying the runner lease cannot recover it.
      // The operator can re-seal it through the authenticated recovery path.
      evidence = 'SEAL_FAILED';
    }
  }
  if (completed.state !== 'SUPERSEDED' && githubSettings?.enabled && githubSettings.token) {
    try {
      const job = await database('engine_job as j')
        .join('bootstrap_operation as b', 'b.id', 'j.repository_id')
        .where('j.id', id)
        .select('j.*', 'b.owner', 'b.name')
        .first();
      if (job && ['pipeline.pr', 'pipeline.merge'].includes(job.type)) {
        const qualityGate = await evaluateAndPublishQualityGate(database, job, githubSettings, evidenceRoot);
        qualityGateStatus = qualityGate.published ? 'PUBLISHED' : 'NOT_PUBLISHED';
      }
    } catch {
      // A GitHub failure cannot roll back the durable runner result; the authenticated
      // quality-gate endpoint can retry publication without rerunning the pipeline.
      qualityGateStatus = 'PUBLISH_FAILED';
    }
  }
  return {
    ...completed,
    ...(evidence ? { evidence } : {}),
    ...(qualityGateStatus ? { qualityGate: qualityGateStatus } : {}),
  };
}
