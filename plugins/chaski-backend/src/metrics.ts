import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { accessibleRepositories } from './repositories';

export const METRICS_DEFINITION_VERSION = 'chaski-metrics-v1';

export type MetricOrigin = 'REAL_LOCAL' | 'SIMULATED';

export type DeploymentRecord = {
  deploymentId: string;
  repositoryId: string;
  commitSha: string;
  environment: string;
  origin: MetricOrigin;
  /** Whether the change actually mutated the target environment (excludes pre-apply rejections). */
  applied: boolean;
  /** Rollbacks are recovery actions, not new feature changes. */
  isRollback?: boolean;
  status: 'HEALTHY' | 'FAILED' | 'REJECTED';
  committedAt: number | null;
  branchFirstCommitAt?: number | null;
  appliedAt: number;
  healthyAt: number | null;
};

export type IncidentRecord = {
  incidentId: string;
  deploymentId: string;
  environment: string;
  origin: MetricOrigin;
  detectedAt: number;
  restoredAt: number | null;
};

export type AuxiliaryInputs = {
  pipelineDurationsMs?: number[];
  pollingDelaysMs?: number[];
  fixRequested?: number;
  fixVerified?: number;
  provisionsCompleted?: number;
};

export type MetricsQuery = {
  windowDays: number;
  nowMs: number;
  environment: string;
  origin: MetricOrigin;
  observationHours?: number;
};

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Pure, traceable calculation of the four H13 laboratory delivery metrics + auxiliaries.
 * Never mixes REAL_LOCAL and SIMULATED origins; never returns 0% when there are no samples.
 */
export function computeMetrics(
  deployments: DeploymentRecord[],
  incidents: IncidentRecord[],
  query: MetricsQuery,
  auxiliary: AuxiliaryInputs = {},
) {
  const windowMs = query.windowDays * 24 * 60 * 60 * 1000;
  const windowStart = query.nowMs - windowMs;
  const observationMs = (query.observationHours ?? 24) * 60 * 60 * 1000;

  // Deduplicate by deploymentId, filter strictly by origin, environment, window, and non-rollback applied changes.
  const seenDeployments = new Map<string, DeploymentRecord>();
  for (const dep of deployments) {
    if (dep.origin !== query.origin) continue;
    if (dep.environment !== query.environment) continue;
    if (dep.isRollback) continue;
    if (!dep.applied || dep.status === 'REJECTED') continue;
    if (dep.appliedAt < windowStart || dep.appliedAt > query.nowMs) continue;
    if (!seenDeployments.has(dep.deploymentId)) {
      seenDeployments.set(dep.deploymentId, dep);
    }
  }
  const eligible = [...seenDeployments.values()];
  const healthy = eligible.filter(d => d.status === 'HEALTHY');

  // Frequency: unique healthy deployments / windowDays.
  const frequency =
    eligible.length === 0
      ? { status: 'NO_DATA' as const, value: null, count: 0, unit: 'despliegues/día' }
      : {
          status: 'OK' as const,
          value: Number((healthy.length / query.windowDays).toFixed(4)),
          count: healthy.length,
          unit: 'despliegues/día',
        };

  // Lead time: median(healthyAt - committedAt) per first incorporated commit SHA.
  const seenCommits = new Set<string>();
  const leadMinutes: number[] = [];
  const branchLeadMinutes: number[] = [];
  for (const dep of [...healthy].sort((a, b) => (a.healthyAt ?? 0) - (b.healthyAt ?? 0))) {
    if (seenCommits.has(dep.commitSha)) continue;
    seenCommits.add(dep.commitSha);
    if (dep.committedAt !== null && dep.healthyAt !== null && dep.healthyAt >= dep.committedAt) {
      leadMinutes.push((dep.healthyAt - dep.committedAt) / 60000);
    }
    if (
      typeof dep.branchFirstCommitAt === 'number' &&
      dep.healthyAt !== null &&
      dep.healthyAt >= dep.branchFirstCommitAt
    ) {
      branchLeadMinutes.push((dep.healthyAt - dep.branchFirstCommitAt) / 60000);
    }
  }
  const leadTime =
    leadMinutes.length === 0
      ? {
          status: 'NO_DATA' as const,
          value: null,
          sampleSize: 0,
          unit: 'minutos',
          branchFirstCommitMedianMinutes: null,
        }
      : {
          status: 'OK' as const,
          value: Number((median(leadMinutes) as number).toFixed(2)),
          sampleSize: leadMinutes.length,
          unit: 'minutos',
          branchFirstCommitMedianMinutes:
            branchLeadMinutes.length > 0
              ? Number((median(branchLeadMinutes) as number).toFixed(2))
              : null,
        };

  // Deduplicate incidents by incidentId, filter by origin & environment.
  const seenIncidents = new Map<string, IncidentRecord>();
  for (const inc of incidents) {
    if (inc.origin !== query.origin || inc.environment !== query.environment) continue;
    if (!seenIncidents.has(inc.incidentId)) seenIncidents.set(inc.incidentId, inc);
  }
  const matchingIncidents = [...seenIncidents.values()];

  // CFR: distinct eligible deployments that failed after apply OR caused an incident within observation window.
  const eligibleIds = new Set(eligible.map(d => d.deploymentId));
  const failedDeploymentIds = new Set<string>();
  for (const dep of eligible) {
    if (dep.status === 'FAILED') failedDeploymentIds.add(dep.deploymentId);
  }
  for (const inc of matchingIncidents) {
    if (!eligibleIds.has(inc.deploymentId)) continue;
    const dep = seenDeployments.get(inc.deploymentId)!;
    if (inc.detectedAt >= dep.appliedAt && inc.detectedAt - dep.appliedAt <= observationMs) {
      failedDeploymentIds.add(inc.deploymentId);
    }
  }
  const provisional = eligible.some(d => query.nowMs - d.appliedAt < observationMs);
  const changeFailureRate =
    eligible.length === 0
      ? {
          status: 'NO_DATA' as const,
          value: null,
          failedCount: 0,
          eligibleCount: 0,
          provisional: false,
          unit: '%',
        }
      : {
          status: 'OK' as const,
          value: Number(((failedDeploymentIds.size / eligible.length) * 100).toFixed(2)),
          failedCount: failedDeploymentIds.size,
          eligibleCount: eligible.length,
          provisional,
          unit: '%',
        };

  // Recovery time (MTTR): median(restoredAt - detectedAt) for recovered incidents; open incidents kept separate.
  const windowIncidents = matchingIncidents.filter(
    inc => inc.detectedAt >= windowStart && inc.detectedAt <= query.nowMs,
  );
  const recoveredMinutes: number[] = [];
  const openIncidents: Array<{ incidentId: string; deploymentId: string; elapsedMinutes: number }> = [];
  for (const inc of windowIncidents) {
    if (inc.restoredAt !== null && inc.restoredAt >= inc.detectedAt) {
      recoveredMinutes.push((inc.restoredAt - inc.detectedAt) / 60000);
    } else if (inc.restoredAt === null) {
      openIncidents.push({
        incidentId: inc.incidentId,
        deploymentId: inc.deploymentId,
        elapsedMinutes: Number(((query.nowMs - inc.detectedAt) / 60000).toFixed(2)),
      });
    }
  }
  const recoveryTime =
    recoveredMinutes.length === 0
      ? {
          status: 'NO_DATA' as const,
          value: null,
          recoveredCount: 0,
          openIncidents,
          unit: 'minutos',
        }
      : {
          status: 'OK' as const,
          value: Number((median(recoveredMinutes) as number).toFixed(2)),
          recoveredCount: recoveredMinutes.length,
          openIncidents,
          unit: 'minutos',
        };

  return {
    title: 'Métricas de entrega del laboratorio',
    definitionVersion: METRICS_DEFINITION_VERSION,
    caveat:
      'Métricas del laboratorio local; no representan rendimiento de producción real ni cubren todas las definiciones actuales de DORA.',
    windowDays: query.windowDays,
    windowStartUtc: new Date(windowStart).toISOString(),
    windowEndUtc: new Date(query.nowMs).toISOString(),
    environment: query.environment,
    origin: query.origin,
    observationHours: query.observationHours ?? 24,
    metrics: {
      deploymentFrequency: frequency,
      leadTime,
      changeFailureRate,
      recoveryTime,
    },
    auxiliary: {
      note: 'Indicadores auxiliares operativos (no etiquetados DORA).',
      pipelineMedianSeconds:
        auxiliary.pipelineDurationsMs && auxiliary.pipelineDurationsMs.length > 0
          ? Number(((median(auxiliary.pipelineDurationsMs) as number) / 1000).toFixed(2))
          : null,
      pollingMedianMs:
        auxiliary.pollingDelaysMs && auxiliary.pollingDelaysMs.length > 0
          ? Number((median(auxiliary.pollingDelaysMs) as number).toFixed(2))
          : null,
      fixRequested: auxiliary.fixRequested ?? 0,
      fixVerified: auxiliary.fixVerified ?? 0,
      provisionsCompleted: auxiliary.provisionsCompleted ?? 0,
    },
    records: {
      deployments: eligible.map(d => ({
        deploymentId: d.deploymentId,
        repositoryId: d.repositoryId,
        commitSha: d.commitSha,
        status: d.status,
        appliedAt: new Date(d.appliedAt).toISOString(),
        healthyAt: d.healthyAt ? new Date(d.healthyAt).toISOString() : null,
      })),
      incidents: windowIncidents.map(i => ({
        incidentId: i.incidentId,
        deploymentId: i.deploymentId,
        detectedAt: new Date(i.detectedAt).toISOString(),
        restoredAt: i.restoredAt ? new Date(i.restoredAt).toISOString() : null,
      })),
    },
  };
}

export function formatMetricsCsv(snapshot: ReturnType<typeof computeMetrics>): string {
  const rows = [
    ['definitionVersion', 'origin', 'environment', 'windowDays', 'metric', 'status', 'value', 'unit', 'sample'].join(','),
    [
      snapshot.definitionVersion,
      snapshot.origin,
      snapshot.environment,
      snapshot.windowDays,
      'deploymentFrequency',
      snapshot.metrics.deploymentFrequency.status,
      snapshot.metrics.deploymentFrequency.value ?? 'NO_DATA',
      snapshot.metrics.deploymentFrequency.unit,
      snapshot.metrics.deploymentFrequency.count,
    ].join(','),
    [
      snapshot.definitionVersion,
      snapshot.origin,
      snapshot.environment,
      snapshot.windowDays,
      'leadTime',
      snapshot.metrics.leadTime.status,
      snapshot.metrics.leadTime.value ?? 'NO_DATA',
      snapshot.metrics.leadTime.unit,
      snapshot.metrics.leadTime.sampleSize,
    ].join(','),
    [
      snapshot.definitionVersion,
      snapshot.origin,
      snapshot.environment,
      snapshot.windowDays,
      'changeFailureRate',
      snapshot.metrics.changeFailureRate.status,
      snapshot.metrics.changeFailureRate.value ?? 'NO_DATA',
      snapshot.metrics.changeFailureRate.unit,
      `${snapshot.metrics.changeFailureRate.failedCount}/${snapshot.metrics.changeFailureRate.eligibleCount}`,
    ].join(','),
    [
      snapshot.definitionVersion,
      snapshot.origin,
      snapshot.environment,
      snapshot.windowDays,
      'recoveryTime',
      snapshot.metrics.recoveryTime.status,
      snapshot.metrics.recoveryTime.value ?? 'NO_DATA',
      snapshot.metrics.recoveryTime.unit,
      snapshot.metrics.recoveryTime.recoveredCount,
    ].join(','),
  ];
  return `${rows.join('\n')}\n`;
}

export async function queryLaboratoryMetrics(
  db: Knex,
  identity: BootstrapIdentity,
  params: {
    windowDays?: number;
    environment?: string;
    origin?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const windowDays = Math.min(90, Math.max(1, Number(params.windowDays) || 7));
  const environment = ['prod-local', 'qa', 'dev'].includes(params.environment ?? '')
    ? (params.environment as string)
    : 'prod-local';
  const origin: MetricOrigin =
    params.origin === 'SIMULATED' ? 'SIMULATED' : 'REAL_LOCAL';
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 20));
  const nowMs = Date.now();

  const repoIds = (await accessibleRepositories(db, identity).select('id')).map(
    (r: any) => r.id,
  );
  if (repoIds.length === 0) {
    return {
      ...computeMetrics([], [], { windowDays, nowMs, environment, origin }),
      pagination: { page, pageSize, totalDeployments: 0 },
    };
  }

  const deployments: DeploymentRecord[] = [];
  const incidents: IncidentRecord[] = [];

  if (origin === 'SIMULATED') {
    const demoRows = await db('delivery_demo')
      .whereIn('repository_id', repoIds)
      .where({ environment });
    for (const row of demoRows) {
      const applied = ['HEALTHY', 'FAILED', 'ROLLED_BACK', 'ESCALATED'].includes(row.state);
      let status: DeploymentRecord['status'] = 'REJECTED';
      if (row.state === 'HEALTHY') status = 'HEALTHY';
      else if (applied) status = 'FAILED';
      deployments.push({
        deploymentId: row.id,
        repositoryId: row.repository_id,
        commitSha: row.subject_digest,
        environment: row.environment,
        origin: 'SIMULATED',
        applied,
        status,
        committedAt: Number(row.created_at),
        appliedAt: Number(row.created_at),
        healthyAt: row.state === 'HEALTHY' ? Number(row.created_at) : null,
      });
    }
  } else if (origin === 'REAL_LOCAL') {
    if (environment === 'dev') {
      try {
        const devRows = await db('dev_deployment')
          .whereIn('repository_id', repoIds)
          .whereIn('state', ['HEALTHY', 'ERROR']);
        for (const row of devRows) {
          const updatedAt = Number(row.updated_at);
          deployments.push({
            deploymentId: `dev:${row.job_id}`,
            repositoryId: row.repository_id,
            commitSha: row.sha,
            environment: 'dev',
            origin: 'REAL_LOCAL',
            applied: true,
            status: row.state === 'HEALTHY' ? 'HEALTHY' : 'FAILED',
            committedAt: updatedAt,
            appliedAt: updatedAt,
            healthyAt: row.state === 'HEALTHY' ? updatedAt : null,
          });
        }
      } catch {
        // Table may not exist before migration 20261212000000
      }
    } else if (environment === 'qa' || environment === 'prod-local') {
      try {
        const promoRows = await db('real_promotion')
          .whereIn('repository_id', repoIds)
          .where({ target_env: environment, origin: 'REAL_LOCAL' })
          .whereIn('state', ['HEALTHY', 'FAILED']);
        for (const row of promoRows) {
          const createdAt = Number(row.created_at);
          const updatedAt = Number(row.updated_at);
          deployments.push({
            deploymentId: row.id,
            repositoryId: row.repository_id,
            commitSha: row.sha,
            environment: row.target_env,
            origin: 'REAL_LOCAL',
            applied: true,
            status: row.state === 'HEALTHY' ? 'HEALTHY' : 'FAILED',
            committedAt: createdAt,
            appliedAt: updatedAt,
            healthyAt: row.healthy_at ? Number(row.healthy_at) : null,
          });
        }
      } catch {
        // Table may not exist before migration 20261214000000
      }
    }
  }

  const jobs = origin === 'REAL_LOCAL'
    ? await db('engine_job')
        .whereIn('repository_id', repoIds)
        .whereIn('type', ['pipeline.pr', 'pipeline.merge'])
        .whereIn('state', ['SUCCEEDED', 'FAILED', 'ERROR', 'TIMEOUT'])
        .whereNotNull('started_at')
        .whereBetween('finished_at', [nowMs - windowDays * 86400000, nowMs])
        .select('started_at', 'finished_at')
    : [];
  const pipelineDurationsMs = jobs
    .map((j: any) => Number(j.finished_at) - Number(j.started_at))
    .filter((d: number) => d >= 0);

  let fixRequested = 0;
  let fixVerified = 0;
  try {
    const attempts = await db('fix_attempt').whereIn('repository_id', repoIds);
    fixRequested = attempts.length;
    fixVerified = attempts.filter((a: any) => a.status === 'APPLIED').length;
  } catch {
    // Table may not exist before migration 20261211000000
  }

  const snapshot = computeMetrics(
    deployments,
    incidents,
    { windowDays, nowMs, environment, origin },
    {
      pipelineDurationsMs,
      fixRequested,
      fixVerified,
      provisionsCompleted: repoIds.length,
    },
  );
  const start = (page - 1) * pageSize;
  return {
    ...snapshot,
    records: {
      ...snapshot.records,
      deployments: snapshot.records.deployments.slice(start, start + pageSize),
    },
    pagination: {
      page,
      pageSize,
      totalDeployments: snapshot.records.deployments.length,
    },
  };
}

export function validateMetricsFormat(format: unknown): 'json' | 'csv' {
  if (format === 'csv') return 'csv';
  if (format === 'json' || format === undefined) return 'json';
  throw new BootstrapError(400, 'INVALID_FORMAT', 'Formato de exportación inválido (usa json o csv).');
}
