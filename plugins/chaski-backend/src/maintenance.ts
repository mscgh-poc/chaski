import { createHash, randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { accessibleRepositories } from './repositories';
import { lockRow } from './engine';

export async function planMaintenance(
  db: Knex,
  identity: BootstrapIdentity,
  key: string | undefined,
  input: any,
) {
  if (!identity.ownershipEntityRefs.includes('group:default/chaski-operations'))
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Solo el operador prepara campañas.',
    );
  if (
    !key ||
    !/^[\w-]{8,128}$/.test(key) ||
    !Array.isArray(input?.repositoryIds) ||
    input.repositoryIds.length < 1 ||
    input.repositoryIds.length > 20 ||
    input.repositoryIds.some(
      (id: unknown) => typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id),
    ) ||
    typeof input.image !== 'string' ||
    !/^[a-z0-9][a-z0-9./_-]*@sha256:[a-f0-9]{64}$/.test(input.image)
  )
    throw new BootstrapError(
      400,
      'INVALID_PLAN',
      'Selecciona repositorios y una imagen fijada por digest.',
    );
  const ids = [...new Set<string>(input.repositoryIds)].sort();
  const requestHash = createHash('sha256')
    .update(JSON.stringify({ ids, image: input.image }))
    .digest('hex');
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const previous = await trx('maintenance_plan')
      .where({ actor_ref: identity.userEntityRef, request_key: key })
      .first();
    if (previous) {
      if (previous.request_hash !== requestHash)
        throw new BootstrapError(
          409,
          'KEY_CONFLICT',
          'La clave pertenece a otro plan.',
        );
      return JSON.parse(previous.snapshot);
    }
    const repositories = await accessibleRepositories(trx, identity)
      .whereIn('id', ids)
      .orderBy('id');
    if (repositories.length !== ids.length)
      throw new BootstrapError(404, 'NOT_FOUND', 'Repositorio no accesible.');
    const plan = {
      id: randomUUID(),
      origin: 'REAL_LOCAL',
      kind: 'base-image',
      image: input.image,
      dryRun: true,
      status: 'PLAN_ONLY',
      executionAvailable: false,
      requestHash,
      targets: repositories.map(repo => ({
        repositoryId: repo.id,
        name: repo.name,
        owner: repo.owner,
        baseSha: repo.commit_sha,
        status: 'REQUIRES_SOURCE_REVIEW',
        pullRequest: null,
      })),
      limitations: [
        'No se consultaron imágenes ni se calcularon diffs/lockfiles.',
        'Ejecución y PRs pendientes; no se modificaron repositorios.',
      ],
    };
    await trx('maintenance_plan').insert({
      id: plan.id,
      actor_ref: identity.userEntityRef,
      request_key: key,
      request_hash: requestHash,
      snapshot: JSON.stringify(plan),
      created_at: Date.now(),
    });
    const record = JSON.stringify({
      sequence: head.sequence + 1,
      actor: identity.userEntityRef,
      action: 'maintenance.planned',
      planId: plan.id,
      requestHash,
      origin: 'REAL_LOCAL',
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
    return plan;
  });
}
