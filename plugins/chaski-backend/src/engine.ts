import { createHash, randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { accessibleRepositories } from './repositories';

export type ObservedPullRequest = {
  number: number;
  headSha: string;
  baseSha: string;
  mergeSha: string | null;
  state: 'open' | 'closed' | 'merged';
  updatedAt: string;
  /** GitHub id of the head repository; forks or unknown heads are never run. */
  headRepoId?: string | null;
};
/** Capability of jobs executed by the external runner (H06). */
export const RUNNER_BUILD = 'build';
function pullRequestEventType(
  pr: ObservedPullRequest,
  previous: { state: string } | undefined,
) {
  if (pr.state === 'merged') return 'pr.merged';
  if (pr.state === 'closed') return 'pr.closed';
  if (!previous || previous.state !== 'open') return 'pr.opened';
  return 'pr.synchronized';
}
const exhaustedState = (table: QueueTable) =>
  table === 'outbox_delivery' ? 'DLQ' : 'ERROR';
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
export function lockRow(
  query: Knex.QueryBuilder,
  database: Knex,
  skip = false,
) {
  if (database.client.config.client === 'pg') {
    query.forUpdate();
    if (skip) query.skipLocked();
  }
  return query;
}

/** Caller transaction includes cursor changes, PR projection, event and outbox. */
export async function ingestPullRequest(
  trx: Knex,
  repositoryId: string,
  pr: ObservedPullRequest,
  baseline: boolean,
  source = 'github-poller',
  now = Date.now(),
): Promise<string | undefined> {
  if (
    !Number.isSafeInteger(pr.number) ||
    pr.number < 1 ||
    !/^[a-f0-9]{40}$/.test(pr.headSha) ||
    !/^[a-f0-9]{40}$/.test(pr.baseSha) ||
    (pr.mergeSha !== null && !/^[a-f0-9]{40}$/.test(pr.mergeSha)) ||
    !Number.isFinite(Date.parse(pr.updatedAt)) ||
    !['open', 'closed', 'merged'].includes(pr.state)
  )
    throw new BootstrapError(
      400,
      'INVALID_GITHUB_EVENT',
      'Contrato GitHub inválido.',
    );
  const previous = await trx('pull_request_snapshot')
    .where({ repository_id: repositoryId, number: pr.number })
    .first();
  if (previous && previous.updated_at > pr.updatedAt) return undefined;
  if (
    previous &&
    previous.head_sha === pr.headSha &&
    previous.state === pr.state &&
    previous.base_sha === pr.baseSha &&
    previous.merge_sha === pr.mergeSha
  )
    return undefined;
  await trx('pull_request_snapshot')
    .insert({
      repository_id: repositoryId,
      number: pr.number,
      head_sha: pr.headSha,
      base_sha: pr.baseSha,
      merge_sha: pr.mergeSha,
      state: pr.state,
      updated_at: pr.updatedAt,
      current_job_id: null,
    })
    .onConflict(['repository_id', 'number'])
    .merge();
  await supersedeRunnerJobs(trx, repositoryId, pr, now);
  // Baseline records historical closed PRs without replaying their effects.
  if (baseline && !previous && pr.state !== 'open') return undefined;
  const type = pullRequestEventType(pr, previous);
  const subjectSha = pr.state === 'merged' ? pr.mergeSha : pr.headSha;
  if (!subjectSha)
    throw new BootstrapError(400, 'INVALID_MERGE', 'Falta SHA de merge.');
  const key = digest(`${repositoryId}:${pr.number}:${type}:${subjectSha}`);
  const eventId = randomUUID();
  await trx('domain_event')
    .insert({
      id: eventId,
      dedup_key: key,
      repository_id: repositoryId,
      type,
      schema_version: 1,
      aggregate_id: `${repositoryId}:pr:${pr.number}`,
      occurred_at: pr.updatedAt,
      received_at: now,
      source,
      origin: 'REAL_GITHUB',
      actor_ref: 'service:chaski/github',
      correlation_id: eventId,
      payload: JSON.stringify({ ...pr, subjectSha }),
    })
    .onConflict('dedup_key')
    .ignore();
  const event = await trx('domain_event').where({ dedup_key: key }).first();
  await trx('outbox_delivery')
    .insert({ id: randomUUID(), event_id: event.id, handler: 'contract-v1' })
    .onConflict(['event_id', 'handler'])
    .ignore();
  return event.id as string;
}

type QueueTable = 'outbox_delivery' | 'engine_job';

const currentSubject = (pr: { state: string; headSha: string; mergeSha: string | null }) => {
  if (pr.state === 'open') return pr.headSha;
  if (pr.state === 'merged') return pr.mergeSha;
  return null;
};

/**
 * A new head, close or merge makes runner jobs of other SHAs obsolete: queued ones
 * become SUPERSEDED and running ones receive a cancellation through heartbeat.
 */
async function supersedeRunnerJobs(
  trx: Knex,
  repositoryId: string,
  pr: ObservedPullRequest,
  now: number,
) {
  const subject = currentSubject(pr);
  const stale = () => {
    const query = trx('engine_job')
      .where({ repository_id: repositoryId, pull_request: pr.number })
      .whereNotNull('capability');
    if (subject) query.whereNot({ head_sha: subject });
    return query;
  };
  await stale()
    .where({ state: 'QUEUED' })
    .update({ state: 'SUPERSEDED', finished_at: now, last_error: 'HEAD_CHANGED' });
  await stale().where({ state: 'RUNNING' }).update({ cancel_requested: true });
}
export async function claimWork(
  database: Knex,
  table: QueueTable,
  now = Date.now(),
  leaseMs = 30000,
  capabilities?: string[],
) {
  if (table === 'engine_job')
    // A cancelled job whose runner vanished is closed instead of re-run.
    await database('engine_job')
      .where({ state: 'RUNNING', cancel_requested: true })
      .where('lease_until', '<=', now)
      .update({
        state: 'SUPERSEDED',
        lease_token: null,
        lease_until: null,
        finished_at: now,
        last_error: 'CANCELLED_LEASE_EXPIRED',
      });
  return database.transaction(async trx => {
    const eligible = trx(table)
      .where(builder =>
        builder
          .where(q =>
            q.where({ state: 'QUEUED' }).where('next_attempt_at', '<=', now),
          )
          .orWhere(q =>
            q.where({ state: 'RUNNING' }).where('lease_until', '<=', now),
          ),
      )
      .orderBy('next_attempt_at')
      .orderBy('id')
      .limit(1);
    if (table === 'engine_job') {
      eligible.where({ cancel_requested: false });
      if (capabilities) eligible.whereIn('capability', capabilities);
      else eligible.whereNull('capability');
    }
    const row = await lockRow(eligible, database, true).first();
    if (!row) return undefined;
    if (row.state === 'RUNNING')
      await trx('engine_attempt')
        .where({ object_id: row.id, object_type: table, attempt: row.attempts })
        .update({ finished_at: now, outcome: 'LEASE_EXPIRED' });
    if (row.attempts >= row.max_attempts) {
      await trx(table)
        .where({ id: row.id })
        .update({
          state: exhaustedState(table),
          last_error: 'ATTEMPTS_EXHAUSTED',
          lease_token: null,
          lease_until: null,
        });
      return undefined;
    }
    const lease = {
      state: 'RUNNING',
      attempts: row.attempts + 1,
      lease_token: randomUUID(),
      lease_until: now + leaseMs,
    };
    await trx(table).where({ id: row.id }).update(lease);
    await trx('engine_attempt').insert({
      id: randomUUID(),
      object_id: row.id,
      object_type: table,
      attempt: lease.attempts,
      lease_token: lease.lease_token,
      started_at: now,
    });
    return { ...row, ...lease };
  });
}
export async function heartbeatWork(
  database: Knex,
  table: QueueTable,
  id: string,
  token: string,
  now = Date.now(),
) {
  return (
    (await database(table)
      .where({ id, lease_token: token, state: 'RUNNING' })
      .where('lease_until', '>', now)
      .update({
        lease_until: now + 30000,
        ...(table === 'engine_job' ? { heartbeat_at: now } : {}),
      })) === 1
  );
}
async function ownedLease(
  trx: Knex,
  table: QueueTable,
  id: string,
  token: string,
  now: number,
) {
  const row = await lockRow(
    trx(table).where({ id, lease_token: token, state: 'RUNNING' }),
    trx,
  ).first();
  if (!row || Number(row.lease_until) <= now)
    throw new BootstrapError(409, 'STALE_LEASE', 'Lease vencido o sustituido.');
  return row;
}
export async function failWork(
  database: Knex,
  table: QueueTable,
  id: string,
  token: string,
  now = Date.now(),
) {
  await database.transaction(async trx => {
    const row = await ownedLease(trx, table, id, token, now);
    await trx(table)
      .where({ id })
      .update({
        state:
          row.attempts >= row.max_attempts ? exhaustedState(table) : 'QUEUED',
        lease_token: null,
        lease_until: null,
        last_error: 'HANDLER_FAILED',
        next_attempt_at:
          now +
          Math.min(60000, 1000 * 2 ** row.attempts) +
          Math.floor(Math.random() * 1000),
      });
    await trx('engine_attempt')
      .where({ object_id: id, object_type: table, attempt: row.attempts })
      .update({ finished_at: now, outcome: 'FAILED' });
  });
}
export async function deliverEvent(
  database: Knex,
  id: string,
  token: string,
  now = Date.now(),
) {
  await database.transaction(async trx => {
    const delivery = await ownedLease(trx, 'outbox_delivery', id, token, now);
    const event = await trx('domain_event')
      .where({ id: delivery.event_id })
      .first();
    const payload = JSON.parse(event.payload);
    if (event.type !== 'pr.closed') {
      const type =
        event.type === 'pr.merged' ? 'contract.merge' : 'contract.pr';
      await trx('engine_job')
        .insert({
          id: randomUUID(),
          logical_key: digest(
            `${event.repository_id}:${payload.number}:${payload.subjectSha}:${type}`,
          ),
          event_id: event.id,
          repository_id: event.repository_id,
          pull_request: payload.number,
          head_sha: payload.subjectSha,
          type,
          correlation_id: event.correlation_id,
          created_at: now,
        })
        .onConflict('logical_key')
        .ignore();
      await enqueuePipeline(trx, event, payload, now);
    }
    await trx('outbox_delivery').where({ id }).update({
      state: 'DONE',
      lease_token: null,
      lease_until: null,
      last_error: null,
    });
    await trx('engine_attempt')
      .where({
        object_id: id,
        object_type: 'outbox_delivery',
        attempt: delivery.attempts,
      })
      .update({ finished_at: now, outcome: 'DONE' });
  });
}
async function enqueuePipeline(
  trx: Knex,
  event: any,
  payload: any,
  now: number,
) {
  const type = event.type === 'pr.merged' ? 'pipeline.merge' : 'pipeline.pr';
  const repository = await trx('bootstrap_operation')
    .where({ id: event.repository_id })
    .first();
  const snapshot = await trx('pull_request_snapshot')
    .where({ repository_id: event.repository_id, number: payload.number })
    .first();
  // Only the base repository's own branches run; forks/unknown heads are rejected.
  const trusted =
    type === 'pipeline.merge' ||
    (Boolean(payload.headRepoId) &&
      String(payload.headRepoId) === String(repository?.repo_id));
  const current =
    snapshot &&
    currentSubject({
      state: snapshot.state,
      headSha: snapshot.head_sha,
      mergeSha: snapshot.merge_sha,
    }) === payload.subjectSha;
  let state = 'QUEUED';
  let reason: string | null = null;
  if (!trusted) {
    state = 'REJECTED';
    reason = 'Rama de un fork o repositorio desconocido; no se ejecuta código.';
  } else if (!current) {
    state = 'SUPERSEDED';
    reason = 'El PR ya cambió de SHA o se cerró antes de encolar.';
  }
  await trx('engine_job')
    .insert({
      id: randomUUID(),
      logical_key: digest(
        `${event.repository_id}:${payload.number}:${payload.subjectSha}:${type}`,
      ),
      event_id: event.id,
      repository_id: event.repository_id,
      pull_request: payload.number,
      head_sha: payload.subjectSha,
      type,
      capability: RUNNER_BUILD,
      state,
      correlation_id: event.correlation_id,
      created_at: now,
      finished_at: state === 'QUEUED' ? null : now,
      result: reason ? JSON.stringify({ reason, qualityGate: 'NOT_EVALUATED' }) : null,
    })
    .onConflict('logical_key')
    .ignore();
}

export async function completeContractJob(
  database: Knex,
  id: string,
  token: string,
  now = Date.now(),
) {
  return database.transaction(async trx => {
    const job = await ownedLease(trx, 'engine_job', id, token, now);
    const snapshot = await lockRow(
      trx('pull_request_snapshot').where({
        repository_id: job.repository_id,
        number: job.pull_request,
      }),
      trx,
    ).first();
    const current =
      snapshot &&
      (job.type === 'contract.merge'
        ? snapshot.state === 'merged' && snapshot.merge_sha === job.head_sha
        : snapshot.state === 'open' && snapshot.head_sha === job.head_sha);
    // T06: a result for an older head is kept as history but never becomes current.
    const state = current ? 'SUCCEEDED' : 'SUPERSEDED';
    await trx('engine_job')
      .where({ id })
      .update({
        state,
        lease_token: null,
        lease_until: null,
        result: JSON.stringify({
          contractVerified: Boolean(current),
          qualityGate: 'NOT_EVALUATED',
          reason: current
            ? 'Contrato y SHA vigentes comprobados; no se ejecutaron scans.'
            : 'El PR cambió o cerró; resultado histórico sin efecto vigente.',
        }),
      });
    if (current)
      await trx('pull_request_snapshot')
        .where({ repository_id: job.repository_id, number: job.pull_request })
        .update({ current_job_id: id });
    await trx('engine_attempt')
      .where({
        object_id: id,
        object_type: 'engine_job',
        attempt: job.attempts,
      })
      .update({ finished_at: now, outcome: state });
    return state;
  });
}
export async function runEngine(database: Knex) {
  for (const table of ['outbox_delivery', 'engine_job'] as const) {
    for (let i = 0; i < 20; i++) {
      const lease = await claimWork(database, table);
      if (!lease) break;
      try {
        await heartbeatWork(database, table, lease.id, lease.lease_token);
        if (table === 'outbox_delivery')
          await deliverEvent(database, lease.id, lease.lease_token);
        else await completeContractJob(database, lease.id, lease.lease_token);
      } catch {
        await failWork(database, table, lease.id, lease.lease_token).catch(
          () => undefined,
        );
      }
    }
  }
}
export async function retryDelivery(
  database: Knex,
  identity: BootstrapIdentity,
  id: string,
) {
  if (!identity.ownershipEntityRefs.includes('group:default/chaski-operations'))
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Solo el operador puede reintentar DLQ.',
    );
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new BootstrapError(404, 'NOT_FOUND', 'Entrega no encontrada.');
  await database.transaction(async trx => {
    const row = await lockRow(
      trx('outbox_delivery').where({ id }),
      trx,
    ).first();
    if (!row)
      throw new BootstrapError(404, 'NOT_FOUND', 'Entrega no encontrada.');
    if (row.state !== 'DLQ')
      throw new BootstrapError(
        409,
        'NOT_DLQ',
        'Solo se reintentan entregas en DLQ.',
      );
    await trx('engine_retry').insert({
      id: randomUUID(),
      delivery_id: id,
      actor_ref: identity.userEntityRef,
      requested_at: Date.now(),
    });
    await trx('outbox_delivery')
      .where({ id })
      .update({
        state: 'QUEUED',
        max_attempts: row.attempts + 3,
        next_attempt_at: 0,
      });
  });
  return { status: 'QUEUED' };
}

export async function engineOverview(
  database: Knex,
  identity: BootstrapIdentity,
) {
  const scope = () => accessibleRepositories(database, identity).select('id');
  const events = await database('domain_event')
    .whereIn('repository_id', scope())
    .orderBy('received_at', 'desc')
    .orderBy('id')
    .limit(30);
  const jobs = await database('engine_job as j')
    .join('bootstrap_operation as b', 'b.id', 'j.repository_id')
    .whereIn('j.repository_id', scope())
    .select('j.*', 'b.owner as repository_owner', 'b.name as repository_name')
    .orderBy('j.created_at', 'desc')
    .orderBy('j.id')
    .limit(30);
  const deliveries = await database('outbox_delivery')
    .whereIn(
      'event_id',
      database('domain_event').whereIn('repository_id', scope()).select('id'),
    )
    .orderBy('id')
    .limit(30);
  const cursors = await database('github_cursor').whereIn(
    'repository_id',
    scope(),
  );
  const deployments = await database('dev_deployment')
    .whereIn('repository_id', scope())
    .select('job_id', 'sha', 'state', 'observed_commit', 'previous_job_id')
    .orderBy('updated_at', 'desc')
    .orderBy('job_id')
    .limit(30);
  return {
    events: events.map(e => ({ ...e, payload: JSON.parse(e.payload) })),
    jobs: jobs.map(({ lease_token, _unused, ...j }) => ({
      ...j,
      result: j.result ? JSON.parse(j.result) : null,
    })),
    deliveries: deliveries.map(({ lease_token, ...d }) => d),
    cursors,
    deployments,
    canRetry: identity.ownershipEntityRefs.includes(
      'group:default/chaski-operations',
    ),
    limit: 30,
  };
}
