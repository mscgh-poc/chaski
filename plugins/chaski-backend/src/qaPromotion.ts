import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { BootstrapError, type BootstrapIdentity } from './bootstrap';
import { lockRow } from './engine';
import {
  appendAuditRecord,
  exportRunnerEvidence,
  requireOperator,
} from './evidenceExport';
import { accessibleRepositories } from './repositories';

const uuidPattern = /^[a-f0-9-]{36}$/;
const shaPattern = /^[a-f0-9]{40}$/;
const hex64Pattern = /^[a-f0-9]{64}$/;
const digestPattern = /^sha256:[a-f0-9]{64}$/;

const hasRole = (identity: BootstrapIdentity, role: string) =>
  identity.ownershipEntityRefs.includes(`group:default/chaski-${role}`);

function requireWritableRole(identity: BootstrapIdentity) {
  if (!hasRole(identity, 'development') && !hasRole(identity, 'operations')) {
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Tu rol no permite solicitar promociones.',
    );
  }
}

function requireApproverRole(identity: BootstrapIdentity) {
  if (!hasRole(identity, 'approvers')) {
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Solo el rol approver puede aprobar promociones a prod-local.',
    );
  }
}

function visibleScope(db: Knex, table: string, identity: BootstrapIdentity) {
  const query = db(table);
  if (!hasRole(identity, 'operations') && !hasRole(identity, 'approvers')) {
    query.whereIn(
      'repository_id',
      accessibleRepositories(db, identity).select('id'),
    );
  }
  return query;
}

export type RecordDastInput = {
  jobId?: string;
  sha?: string;
  digest?: string;
  policyDigest?: string;
  configDigest?: string;
  scanner?: string;
  scanTypes?: string[];
  decision?: string;
  highCount?: number;
  mediumCount?: number;
  lowCount?: number;
  infoCount?: number;
  reportSha256?: string;
  reportPath?: string;
  summary?: Record<string, unknown>;
};

export async function recordDastRun(
  db: Knex,
  identity: BootstrapIdentity,
  input: RecordDastInput,
) {
  requireOperator(identity);
  if (
    !uuidPattern.test(input?.jobId ?? '') ||
    !shaPattern.test(input?.sha ?? '') ||
    !digestPattern.test(input?.digest ?? '') ||
    !hex64Pattern.test(input?.policyDigest ?? '') ||
    !hex64Pattern.test(input?.configDigest ?? '') ||
    !hex64Pattern.test(input?.reportSha256 ?? '') ||
    input?.scanner !== 'owasp-zap' ||
    !['PASS', 'FAIL', 'ERROR'].includes(input?.decision ?? '')
  ) {
    throw new BootstrapError(
      400,
      'DAST_INPUT_INVALID',
      'Se requieren jobId, sha, digest, policyDigest, configDigest, reportSha256, scanner owasp-zap y decisión válida.',
    );
  }
  const scanTypes = Array.isArray(input.scanTypes)
    ? input.scanTypes.filter(t => t === 'baseline' || t === 'api')
    : [];
  if (scanTypes.length === 0) {
    throw new BootstrapError(
      400,
      'DAST_INPUT_INVALID',
      'scanTypes debe incluir baseline y/o api.',
    );
  }
  const highCount = Math.max(0, Math.floor(Number(input.highCount ?? 0)));
  const mediumCount = Math.max(0, Math.floor(Number(input.mediumCount ?? 0)));
  const lowCount = Math.max(0, Math.floor(Number(input.lowCount ?? 0)));
  const infoCount = Math.max(0, Math.floor(Number(input.infoCount ?? 0)));
  if (input.decision === 'PASS' && highCount > 0) {
    throw new BootstrapError(
      409,
      'DAST_POLICY_VIOLATION',
      'No se puede registrar PASS con hallazgos HIGH en DAST.',
    );
  }

  const job = await db('engine_job').where({ id: input.jobId }).first();
  if (!job) {
    throw new BootstrapError(404, 'NOT_FOUND', 'Ejecución no encontrada.');
  }
  const result = job.result ? JSON.parse(job.result) : undefined;
  if (job.head_sha !== input.sha || result?.image?.id !== input.digest) {
    throw new BootstrapError(
      409,
      'DAST_SUBJECT_MISMATCH',
      'El SHA o digest del reporte DAST no coincide con la ejecución.',
    );
  }

  const now = Date.now();
  const id = randomUUID();
  const row = {
    id,
    job_id: job.id,
    repository_id: job.repository_id,
    sha: input.sha,
    digest: input.digest,
    policy_digest: input.policyDigest,
    config_digest: input.configDigest,
    origin: 'REAL_LOCAL',
    scanner: 'owasp-zap',
    scan_types: JSON.stringify(scanTypes),
    decision: input.decision,
    high_count: highCount,
    medium_count: mediumCount,
    low_count: lowCount,
    info_count: infoCount,
    report_sha256: input.reportSha256,
    report_path:
      typeof input.reportPath === 'string'
        ? input.reportPath.slice(0, 512)
        : null,
    summary: JSON.stringify(input.summary ?? {}),
    actor_ref: identity.userEntityRef,
    created_at: now,
  };

  await db.transaction(async trx => {
    await trx('dast_run').insert(row);
    await appendAuditRecord(trx, {
      action: 'dast.recorded',
      actor: identity.userEntityRef,
      origin: 'REAL_LOCAL',
      jobId: job.id,
      dastRunId: id,
      sha: input.sha,
      digest: input.digest,
      configDigest: input.configDigest,
      scanner: 'owasp-zap',
      decision: input.decision,
      reportSha256: input.reportSha256,
    });
  });

  return {
    id,
    jobId: job.id,
    repositoryId: job.repository_id,
    sha: row.sha,
    digest: row.digest,
    policyDigest: row.policy_digest,
    configDigest: row.config_digest,
    origin: 'REAL_LOCAL',
    scanner: 'owasp-zap',
    scanTypes,
    decision: row.decision,
    highCount,
    mediumCount,
    lowCount,
    infoCount,
    reportSha256: row.report_sha256,
    createdAt: now,
  };
}

export async function listDastRuns(db: Knex, identity: BootstrapIdentity) {
  const rows = await visibleScope(db, 'dast_run', identity)
    .orderBy('created_at', 'desc')
    .limit(50);
  return rows.map((r: any) => ({
    id: r.id,
    jobId: r.job_id,
    repositoryId: r.repository_id,
    sha: r.sha,
    digest: r.digest,
    policyDigest: r.policy_digest,
    configDigest: r.config_digest,
    origin: r.origin,
    scanner: r.scanner,
    scanTypes: JSON.parse(r.scan_types),
    decision: r.decision,
    highCount: r.high_count,
    mediumCount: r.medium_count,
    lowCount: r.low_count,
    infoCount: r.info_count,
    reportSha256: r.report_sha256,
    reportPath: r.report_path,
    createdAt: Number(r.created_at),
  }));
}

export async function qaPromotionPreflight(
  db: Knex,
  identity: BootstrapIdentity,
  jobId: string,
  evidenceRoot?: string,
  configDigest?: string,
) {
  if (!uuidPattern.test(jobId)) {
    throw new BootstrapError(404, 'NOT_FOUND', 'Ejecución no encontrada.');
  }
  const job = await db('engine_job')
    .where({ id: jobId })
    .whereIn('repository_id', accessibleRepositories(db, identity).select('id'))
    .first();
  if (!job) throw new BootstrapError(404, 'NOT_FOUND', 'Ejecución no encontrada.');

  const [deployed, evidence, merge] = await Promise.all([
    db('dev_deployment')
      .where({ job_id: jobId, repository_id: job.repository_id })
      .first(),
    db('runner_evidence')
      .where({ job_id: jobId, repository_id: job.repository_id })
      .first(),
    job.type === 'pipeline.merge'
      ? db('domain_event')
          .where({
            id: job.event_id,
            repository_id: job.repository_id,
            type: 'pr.merged',
            origin: 'REAL_GITHUB',
          })
          .first()
      : undefined,
  ]);
  const result = job.result ? JSON.parse(job.result) : undefined;
  const digest = result?.image?.id;
  const gate = result?.qualityGate;
  const reasons: string[] = [];
  if (!merge || JSON.parse(merge.payload).subjectSha !== job.head_sha) {
    reasons.push('MERGE_REQUIRED');
  }
  if (
    deployed?.state !== 'HEALTHY' ||
    !shaPattern.test(deployed.observed_commit ?? '') ||
    deployed.sha !== job.head_sha ||
    deployed.digest !== digest
  ) {
    reasons.push('DEV_RELEASE_NOT_HEALTHY');
  }
  if (
    job.state !== 'SUCCEEDED' ||
    result?.checkout?.sha !== job.head_sha ||
    !digestPattern.test(digest ?? '') ||
    gate?.decision !== 'PASS' ||
    gate.sha !== job.head_sha ||
    gate.artifactDigest !== digest ||
    !hex64Pattern.test(gate.policyDigest ?? '') ||
    !evidenceRoot ||
    evidence?.origin !== 'REAL_LOCAL' ||
    evidence.decision !== 'PASS' ||
    evidence.sha !== job.head_sha ||
    evidence.purged_at !== null
  ) {
    reasons.push('VERIFIED_GATE_REQUIRED');
  } else {
    try {
      const { manifest } = await exportRunnerEvidence(
        db,
        evidenceRoot,
        identity,
        jobId,
      );
      if (
        manifest.origin !== 'REAL_LOCAL' ||
        manifest.commitSha !== job.head_sha ||
        manifest.runId !== jobId
      ) {
        reasons.push('VERIFIED_GATE_REQUIRED');
      }
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      reasons.push('VERIFIED_GATE_REQUIRED');
    }
  }

  let validDast: any = undefined;
  try {
    const dastQuery = db('dast_run')
      .where({
        job_id: jobId,
        repository_id: job.repository_id,
        sha: job.head_sha,
        digest: digest ?? '',
        origin: 'REAL_LOCAL',
        scanner: 'owasp-zap',
      })
      .orderBy('created_at', 'desc');
    if (configDigest && hex64Pattern.test(configDigest)) {
      dastQuery.where({ config_digest: configDigest });
    }
    const latestDast = await dastQuery.first();
    if (
      latestDast &&
      latestDast.decision === 'PASS' &&
      latestDast.high_count === 0 &&
      latestDast.policy_digest === gate?.policyDigest
    ) {
      validDast = latestDast;
    }
  } catch {
    // Table may not exist in older unit-test fixtures
  }

  if (!validDast) {
    reasons.push('PROMOTION_RUNTIME_EVIDENCE_REQUIRED');
  }

  return {
    jobId,
    sha: job.head_sha,
    digest: typeof digest === 'string' ? digest : null,
    policyDigest:
      typeof gate?.policyDigest === 'string' ? gate.policyDigest : null,
    configDigest: validDast?.config_digest ?? configDigest ?? null,
    dastRunId: validDast?.id ?? null,
    target: 'qa',
    eligible: reasons.length === 0,
    reasons,
  };
}

export async function requestPromotion(
  db: Knex,
  identity: BootstrapIdentity,
  input: {
    jobId?: string;
    targetEnv?: string;
    configDigest?: string;
    ttlMinutes?: number;
  },
  evidenceRoot?: string,
) {
  requireWritableRole(identity);
  if (
    !uuidPattern.test(input?.jobId ?? '') ||
    !['qa', 'prod-local'].includes(input?.targetEnv ?? '') ||
    !hex64Pattern.test(input?.configDigest ?? '')
  ) {
    throw new BootstrapError(
      400,
      'PROMOTION_INPUT_INVALID',
      'Se requieren jobId, targetEnv (qa | prod-local) y configDigest válido.',
    );
  }
  const jobId = input.jobId!;
  const targetEnv = input.targetEnv as 'qa' | 'prod-local';
  const configDigest = input.configDigest!;
  const ttlMinutes = Math.min(240, Math.max(1, Number(input.ttlMinutes) || 60));

  const preflight = await qaPromotionPreflight(
    db,
    identity,
    jobId,
    evidenceRoot,
    configDigest,
  );
  if (!preflight.eligible || !preflight.digest || !preflight.policyDigest) {
    throw new BootstrapError(
      409,
      'PROMOTION_BLOCKED',
      `Promoción bloqueada: ${preflight.reasons.join(', ')}.`,
    );
  }

  const job = await db('engine_job').where({ id: jobId }).first();
  if (!job) {
    throw new BootstrapError(404, 'NOT_FOUND', 'Ejecución no encontrada.');
  }

  if (targetEnv === 'prod-local') {
    const qaHealthy = await db('real_promotion')
      .where({
        job_id: jobId,
        repository_id: job.repository_id,
        sha: preflight.sha,
        digest: preflight.digest,
        policy_digest: preflight.policyDigest,
        config_digest: configDigest,
        target_env: 'qa',
        state: 'HEALTHY',
        origin: 'REAL_LOCAL',
      })
      .first();
    if (!qaHealthy) {
      throw new BootstrapError(
        409,
        'QA_RELEASE_REQUIRED',
        'prod-local requiere una promoción previa a QA en estado HEALTHY con el mismo digest y configuración.',
      );
    }
  }

  const now = Date.now();
  const id = randomUUID();
  const initialState = targetEnv === 'qa' ? 'APPROVED' : 'PENDING_APPROVAL';
  const row = {
    id,
    job_id: jobId,
    repository_id: job.repository_id,
    sha: preflight.sha,
    digest: preflight.digest,
    policy_digest: preflight.policyDigest,
    config_digest: configDigest,
    dast_run_id: preflight.dastRunId,
    target_env: targetEnv,
    state: initialState,
    origin: 'REAL_LOCAL',
    requested_by: identity.userEntityRef,
    approved_by: null,
    expires_at: now + ttlMinutes * 60_000,
    observed_commit: null,
    created_at: now,
    updated_at: now,
    healthy_at: null,
  };

  await db.transaction(async trx => {
    await trx('real_promotion').insert(row);
    await appendAuditRecord(trx, {
      action: 'promotion.requested',
      actor: identity.userEntityRef,
      origin: 'REAL_LOCAL',
      promotionId: id,
      jobId,
      targetEnv,
      sha: row.sha,
      digest: row.digest,
      policyDigest: row.policy_digest,
      configDigest: row.config_digest,
      state: initialState,
    });
  });

  return presentPromotion(row);
}

export async function approvePromotion(
  db: Knex,
  identity: BootstrapIdentity,
  promotionId: string,
  input: { digest?: string; policyDigest?: string; configDigest?: string },
) {
  requireApproverRole(identity);
  if (!uuidPattern.test(promotionId)) {
    throw new BootstrapError(404, 'NOT_FOUND', 'Promoción no encontrada.');
  }
  return db.transaction(async trx => {
    const row = await lockRow(
      trx('real_promotion').where({ id: promotionId }),
      trx,
    ).first();
    if (!row) {
      throw new BootstrapError(404, 'NOT_FOUND', 'Promoción no encontrada.');
    }
    if (row.state !== 'PENDING_APPROVAL') {
      throw new BootstrapError(
        409,
        'PROMOTION_NOT_PENDING',
        `La promoción está en estado ${row.state}.`,
      );
    }
    if (row.requested_by === identity.userEntityRef) {
      throw new BootstrapError(
        403,
        'SELF_APPROVAL_FORBIDDEN',
        'La aprobación debe realizarla una identidad distinta a la solicitante.',
      );
    }
    const now = Date.now();
    if (now > Number(row.expires_at)) {
      await trx('real_promotion')
        .where({ id: promotionId })
        .update({ state: 'EXPIRED', updated_at: now });
      throw new BootstrapError(
        409,
        'PROMOTION_EXPIRED',
        'La solicitud de promoción ha expirado.',
      );
    }
    if (
      input?.digest !== row.digest ||
      input?.policyDigest !== row.policy_digest ||
      input?.configDigest !== row.config_digest
    ) {
      throw new BootstrapError(
        409,
        'SUBJECT_MISMATCH',
        'El digest, policyDigest o configDigest no coincide con la solicitud vigente.',
      );
    }
    await trx('real_promotion')
      .where({ id: promotionId })
      .update({
        state: 'APPROVED',
        approved_by: identity.userEntityRef,
        updated_at: now,
      });
    await appendAuditRecord(trx, {
      action: 'promotion.approved',
      actor: identity.userEntityRef,
      origin: 'REAL_LOCAL',
      promotionId,
      targetEnv: row.target_env,
      digest: row.digest,
      policyDigest: row.policy_digest,
      configDigest: row.config_digest,
    });
    return presentPromotion({
      ...row,
      state: 'APPROVED',
      approved_by: identity.userEntityRef,
      updated_at: now,
    });
  });
}

export async function completePromotion(
  db: Knex,
  identity: BootstrapIdentity,
  promotionId: string,
  input: { state?: string; observedCommit?: string },
) {
  requireOperator(identity);
  if (
    !uuidPattern.test(promotionId) ||
    !['HEALTHY', 'FAILED'].includes(input?.state ?? '')
  ) {
    throw new BootstrapError(
      400,
      'PROMOTION_INPUT_INVALID',
      'Estado de finalización inválido (HEALTHY | FAILED).',
    );
  }
  if (input.state === 'HEALTHY' && !shaPattern.test(input.observedCommit ?? '')) {
    throw new BootstrapError(
      400,
      'PROMOTION_INPUT_INVALID',
      'observedCommit (40 hex) es obligatorio para HEALTHY.',
    );
  }
  return db.transaction(async trx => {
    const row = await lockRow(
      trx('real_promotion').where({ id: promotionId }),
      trx,
    ).first();
    if (!row) {
      throw new BootstrapError(404, 'NOT_FOUND', 'Promoción no encontrada.');
    }
    if (row.state !== 'APPROVED') {
      throw new BootstrapError(
        409,
        'PROMOTION_NOT_APPROVED',
        `Solo se puede completar una promoción APPROVED (actual: ${row.state}).`,
      );
    }
    const now = Date.now();
    const patch = {
      state: input.state,
      observed_commit: input.observedCommit ?? null,
      updated_at: now,
      healthy_at: input.state === 'HEALTHY' ? now : null,
    };
    await trx('real_promotion').where({ id: promotionId }).update(patch);
    await appendAuditRecord(trx, {
      action: `promotion.${input.state!.toLowerCase()}`,
      actor: identity.userEntityRef,
      origin: 'REAL_LOCAL',
      promotionId,
      targetEnv: row.target_env,
      digest: row.digest,
      observedCommit: patch.observed_commit,
    });
    return presentPromotion({ ...row, ...patch });
  });
}

export async function listPromotions(db: Knex, identity: BootstrapIdentity) {
  const rows = await visibleScope(db, 'real_promotion', identity)
    .orderBy('created_at', 'desc')
    .limit(50);
  return rows.map(presentPromotion);
}

function presentPromotion(row: any) {
  return {
    id: row.id,
    jobId: row.job_id,
    repositoryId: row.repository_id,
    sha: row.sha,
    digest: row.digest,
    policyDigest: row.policy_digest,
    configDigest: row.config_digest,
    dastRunId: row.dast_run_id,
    targetEnv: row.target_env,
    state: row.state,
    origin: row.origin,
    requestedBy: row.requested_by,
    approvedBy: row.approved_by,
    expiresAt: Number(row.expires_at),
    observedCommit: row.observed_commit,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    healthyAt: row.healthy_at ? Number(row.healthy_at) : null,
  };
}
