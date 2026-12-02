import { createHash, randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { accessibleRepositories } from './repositories';
import { simulationEvidence } from './simulation';
import { lockRow } from './engine';

const has = (identity: BootstrapIdentity, role: string) =>
  identity.ownershipEntityRefs.includes(`group:default/chaski-${role}`);
const present = (row: any) => ({
  ...row,
  origin: 'SIMULATED',
  deploymentAllowed: false,
  scannerExecuted: false,
  runtimeUrl: null,
});
function deny(code: string, message: string): never {
  throw new BootstrapError(409, code, message);
}
function writable(identity: BootstrapIdentity) {
  if (!has(identity, 'development') && !has(identity, 'operations'))
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Tu rol no permite cambiar entregas demo.',
    );
}
function visible(db: Knex, identity: BootstrapIdentity) {
  const query = db('delivery_demo');
  if (!has(identity, 'operations') && !has(identity, 'approvers'))
    query.whereIn(
      'repository_id',
      accessibleRepositories(db, identity).select('id'),
    );
  return query;
}
async function audit(
  trx: Knex,
  head: any,
  identity: BootstrapIdentity,
  action: string,
  row: any,
) {
  const record = JSON.stringify({
    sequence: head.sequence + 1,
    action,
    actor: identity.userEntityRef,
    runId: row.id,
    origin: 'SIMULATED',
    subjectDigest: row.subject_digest,
    revision: row.revision,
    state: row.state,
    environment: row.environment,
    timestamp: Date.now(),
  });
  const hash = createHash('sha256')
    .update(head.hash + record)
    .digest('hex');
  await trx('simulation_audit').insert({
    sequence: head.sequence + 1,
    previous_hash: head.hash,
    record_hash: hash,
    record,
  });
  await trx('simulation_audit_head')
    .where({ id: 1 })
    .update({ sequence: head.sequence + 1, hash });
}
export async function listDeliveryDemos(db: Knex, identity: BootstrapIdentity) {
  return (
    await visible(db, identity).orderBy('created_at', 'desc').limit(50)
  ).map(present);
}
export async function createDeliveryDemo(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  key: string | undefined,
  sourceRunId: string,
) {
  writable(identity);
  if (
    !key ||
    !/^[\w-]{8,128}$/.test(key) ||
    !/^[a-f0-9-]{36}$/.test(sourceRunId)
  )
    throw new BootstrapError(
      400,
      'INVALID_INPUT',
      'Se requiere run y clave idempotente.',
    );
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    await simulationEvidence(trx, root, identity, sourceRunId);
    const prior = await trx('delivery_demo')
      .where({ actor_ref: identity.userEntityRef, request_key: key })
      .first();
    if (prior) {
      if (prior.source_run_id !== sourceRunId)
        deny('KEY_CONFLICT', 'La clave identifica otra entrega.');
      return present(prior);
    }
    const source = await trx('simulation_run')
      .where({ id: sourceRunId })
      .first();
    if (source.decision !== 'PASS')
      deny('GATE_BLOCKED', 'El escenario de calidad no está aprobado.');
    const previous = await trx('delivery_demo')
      .where({
        repository_id: source.repository_id,
        environment: 'dev',
        state: 'HEALTHY',
      })
      .orderBy('created_at', 'desc')
      .first();
    const row = {
      id: randomUUID(),
      repository_id: source.repository_id,
      source_run_id: sourceRunId,
      actor_ref: identity.userEntityRef,
      request_key: key,
      subject_digest: source.manifest_hash,
      environment: 'dev',
      state: 'REQUESTED',
      dast: 'NOT_EXECUTED',
      revision: 1,
      failures: 0,
      previous_id: previous?.id ?? null,
      created_at: Date.now(),
    };
    await trx('delivery_demo').insert(row);
    await trx('evidence_hold')
      .insert({ run_id: sourceRunId, reason: `demo-release:${row.id}` })
      .onConflict('run_id')
      .ignore();
    await audit(trx, head, identity, 'delivery.demo.created', row);
    return present(row);
  });
}
/** Explicit scenario transitions: no Kubernetes, network scan, or production mutation. */
export async function advanceDeliveryDemo(
  db: Knex,
  identity: BootstrapIdentity,
  id: string,
  input: any,
) {
  if (
    !input ||
    !Number.isInteger(input.revision) ||
    typeof input.action !== 'string'
  )
    throw new BootstrapError(
      400,
      'INVALID_INPUT',
      'Se requiere acción y revisión.',
    );
  if (input.action === 'approve') {
    if (!has(identity, 'approvers'))
      throw new BootstrapError(403, 'FORBIDDEN', 'Se requiere rol aprobador.');
  } else writable(identity);
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const row = await visible(trx, identity).where({ id }).first();
    if (!row)
      throw new BootstrapError(404, 'NOT_FOUND', 'Entrega no accesible.');
    if (row.revision !== input.revision)
      deny('STALE_REVISION', 'La entrega cambió; vuelve a consultarla.');
    const next = { ...row, revision: row.revision + 1 };
    switch (input.action) {
      case 'reconcile':
        if (row.state !== 'REQUESTED')
          deny('INVALID_STATE', 'La entrega no está solicitada.');
        next.state = 'VERIFYING';
        break;
      case 'healthy':
        if (!['VERIFYING', 'HEALTHY'].includes(row.state))
          deny('INVALID_STATE', 'No se puede confirmar salud.');
        next.state = 'HEALTHY';
        next.failures = 0;
        break;
      case 'dast-pass':
      case 'dast-fail':
      case 'dast-error':
        if (row.state !== 'HEALTHY')
          deny('INVALID_STATE', 'Se requiere entrega saludable.');
        next.dast = input.action.slice(5).toUpperCase();
        break;
      case 'qa':
        if (
          row.environment !== 'dev' ||
          row.state !== 'HEALTHY' ||
          row.dast !== 'PASS'
        )
          deny(
            'PROMOTION_BLOCKED',
            'QA requiere gate, salud y DAST aprobados.',
          );
        next.environment = 'qa';
        next.state = 'VERIFYING';
        next.dast = 'NOT_EXECUTED';
        next.previous_id = null;
        break;
      case 'request-production':
        if (
          row.environment !== 'qa' ||
          row.state !== 'HEALTHY' ||
          row.dast !== 'PASS'
        )
          deny(
            'PROMOTION_BLOCKED',
            'Se requiere QA saludable con DAST aprobado.',
          );
        next.state = 'AWAITING_APPROVAL';
        next.approval_requester = identity.userEntityRef;
        next.approval_expires_at = Date.now() + 900000;
        break;
      case 'approve':
        if (
          row.state !== 'AWAITING_APPROVAL' ||
          Number(row.approval_expires_at) <= Date.now() ||
          row.approval_requester === identity.userEntityRef ||
          input.subjectDigest !== row.subject_digest
        )
          deny(
            'INVALID_APPROVAL',
            'Aprobación vencida, propia o para otro sujeto.',
          );
        next.approver_ref = identity.userEntityRef;
        next.environment = 'prod-local';
        next.state = 'VERIFYING';
        next.dast = 'NOT_EXECUTED';
        next.previous_id = null;
        break;
      case 'failure':
        if (!['HEALTHY', 'VERIFYING'].includes(row.state))
          deny('INVALID_STATE', 'Incidente ya resuelto o escalado.');
        next.failures = row.failures + 1;
        if (next.failures >= 3) {
          const previous =
            row.previous_id &&
            (await trx('delivery_demo')
              .where({
                id: row.previous_id,
                repository_id: row.repository_id,
                environment: row.environment,
                state: 'HEALTHY',
              })
              .first());
          next.state = previous ? 'ROLLED_BACK' : 'ESCALATED';
        }
        break;
      default:
        throw new BootstrapError(400, 'INVALID_ACTION', 'Acción desconocida.');
    }
    await trx('delivery_demo').where({ id }).update(next);
    await audit(trx, head, identity, `delivery.demo.${input.action}`, next);
    return present(next);
  });
}
