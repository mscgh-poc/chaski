import { createHash, randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { accessibleRepositories } from './repositories';
import { lockRow } from './engine';
import { sealEvidence, verifyEvidence } from './evidence';

export function visibleSimulations(db: Knex, identity: BootstrapIdentity) {
  return db('simulation_run').whereIn(
    'repository_id',
    accessibleRepositories(db, identity).select('id'),
  );
}
export function presentSimulation(row: any) {
  return {
    ...row,
    origin: 'SIMULATED',
    realGate: 'NOT_EVALUATED',
    deploymentAllowed: false,
  };
}
export async function createSimulation(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  key: string | undefined,
  input: any,
) {
  if (
    !identity.ownershipEntityRefs.some(g =>
      [
        'group:default/chaski-development',
        'group:default/chaski-operations',
      ].includes(g),
    )
  )
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Tu rol no permite ejecutar escenarios.',
    );
  if (
    !key ||
    !/^[a-zA-Z0-9_-]{8,128}$/.test(key) ||
    !input ||
    !['success', 'failure', 'error'].includes(input.scenario) ||
    typeof input.repositoryId !== 'string' ||
    !/^[a-f0-9-]{36}$/.test(input.repositoryId) ||
    Object.keys(input).some(k => !['repositoryId', 'scenario'].includes(k))
  )
    throw new BootstrapError(
      400,
      'INVALID_SCENARIO',
      'Escenario, repositorio o clave inválidos.',
    );
  return db.transaction(async trx => {
    // Single head lock serializes idempotency and audit sequence across processes.
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const repo = await accessibleRepositories(trx, identity)
      .where({ id: input.repositoryId })
      .first();
    if (!repo)
      throw new BootstrapError(404, 'NOT_FOUND', 'Repositorio no accesible.');
    const existing = await trx('simulation_run')
      .where({ actor_ref: identity.userEntityRef, request_key: key })
      .first();
    if (existing) {
      if (
        existing.repository_id !== repo.id ||
        existing.scenario !== input.scenario
      )
        throw new BootstrapError(
          409,
          'KEY_CONFLICT',
          'La clave ya identifica otro escenario.',
        );
      return presentSimulation(existing);
    }
    const id = randomUUID();
    const decision = { success: 'PASS', failure: 'FAIL', error: 'ERROR' }[
      input.scenario as 'success' | 'failure' | 'error'
    ];
    const report = {
      origin: 'SIMULATED',
      scenario: input.scenario,
      decision,
      realGate: 'NOT_EVALUATED',
      deploymentAllowed: false,
      scannerExecuted: false,
      summary: {
        success: 'Escenario de éxito simulado.',
        failure: 'Hallazgo HIGH sintético para demostrar un bloqueo.',
        error: 'Error técnico sintético para demostrar fallo seguro.',
      }[input.scenario as 'success' | 'failure' | 'error'],
    };
    const bundle = await sealEvidence(
      root,
      { runId: id, commitSha: repo.commit_sha, origin: 'SIMULATED' },
      {
        'report.json': Buffer.from(JSON.stringify(report, null, 2)),
        'summary.txt': Buffer.from(
          `SIMULATED\n${report.summary}\nNo se ejecutaron scanners. No autoriza despliegues ni aprueba calidad real.\n`,
        ),
      },
    );
    const row = {
      id,
      actor_ref: identity.userEntityRef,
      repository_id: repo.id,
      request_key: key,
      scenario: input.scenario,
      commit_sha: repo.commit_sha,
      decision,
      bundle_id: bundle.id,
      manifest_hash: bundle.manifestHash,
      created_at: Date.now(),
    };
    await trx('simulation_run').insert(row);
    const record = JSON.stringify({
      sequence: head.sequence + 1,
      actor: identity.userEntityRef,
      action: 'simulation.created',
      runId: id,
      origin: 'SIMULATED',
      manifestHash: bundle.manifestHash,
      timestamp: row.created_at,
    });
    const recordHash = createHash('sha256')
      .update(head.hash)
      .update(record)
      .digest('hex');
    await trx('simulation_audit').insert({
      sequence: head.sequence + 1,
      previous_hash: head.hash,
      record_hash: recordHash,
      record,
    });
    await trx('simulation_audit_head')
      .where({ id: 1 })
      .update({ sequence: head.sequence + 1, hash: recordHash });
    return presentSimulation(row);
  });
}
export async function simulationEvidence(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  id: string,
) {
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
  const row = await visibleSimulations(db, identity).where({ id }).first();
  if (!row)
    throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
  if (row.purged_at)
    throw new BootstrapError(410, 'PURGED', 'Evidencia purgada por retención.');
  try {
    return {
      origin: 'SIMULATED',
      manifestHash: row.manifest_hash,
      zipHash: row.zip_hash ?? null,
      manifest: await verifyEvidence(root, row.bundle_id, row.manifest_hash),
      realGate: 'NOT_EVALUATED',
      deploymentAllowed: false,
    };
  } catch {
    throw new BootstrapError(
      409,
      'INTEGRITY_FAILED',
      'La evidencia no supera la verificación de integridad.',
    );
  }
}
