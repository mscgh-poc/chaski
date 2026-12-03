import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { appendAuditRecord } from './evidenceExport';
import type { GithubSettings } from './github';
import { GithubClient } from './publish';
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

/** Deterministic Dockerfile base-image pin updater (H11.1). */
export function updateDockerfileBaseImage(content: string, newImage: string) {
  const updated = content.replace(
    /^(FROM\s+)([^\s]+)(\s+AS\s+[^\s]+|\s*)$/gim,
    `$1${newImage}$3`,
  );
  return { changed: updated !== content, updated };
}

/**
 * H11.1: Executes a persisted maintenance plan sequentially (concurrency=1),
 * idempotently opening one draft PR per managed repository without automerge.
 */
export async function executeMaintenancePlan(
  db: Knex,
  identity: BootstrapIdentity,
  githubSettings: GithubSettings,
  planId: string,
  client?: GithubClient,
) {
  if (!identity.ownershipEntityRefs.includes('group:default/chaski-operations'))
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Solo el operador ejecuta campañas de mantenimiento.',
    );
  if (!/^[a-f0-9-]{36}$/.test(planId))
    throw new BootstrapError(400, 'INVALID_PLAN', 'Identificador de plan inválido.');
  const planRow = await db('maintenance_plan').where({ id: planId }).first();
  if (!planRow)
    throw new BootstrapError(404, 'NOT_FOUND', 'Plan de mantenimiento no encontrado.');
  const plan = JSON.parse(planRow.snapshot);
  if (!client && (!githubSettings.enabled || !githubSettings.token))
    throw new BootstrapError(503, 'SCM_DISABLED', 'GitHub no habilitado para ejecutar campaña.');
  const gh = client ?? new GithubClient(githubSettings.token!);
  const branchName = `chaski/maint/${planId.slice(0, 8)}`;
  const results: Array<Record<string, unknown>> = [];

  for (const target of plan.targets) {
    const existing = await db('maintenance_execution')
      .where({ plan_id: planId, repository_id: target.repositoryId })
      .first();
    if (existing) {
      results.push({
        repositoryId: target.repositoryId,
        name: target.name,
        status: existing.status,
        branchName: existing.branch_name,
        prNumber: existing.pr_number,
        prUrl: existing.pr_url,
        replayed: true,
      });
      continue;
    }
    const repoPath = `/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.name)}`;
    try {
      const dockerfile = await gh.call(
        'GET',
        `${repoPath}/contents/Dockerfile?ref=${encodeURIComponent(target.baseSha)}`,
      );
      const original = Buffer.from(dockerfile.content, 'base64').toString('utf8');
      const { changed, updated } = updateDockerfileBaseImage(original, plan.image);
      if (!changed) {
        await db('maintenance_execution').insert({
          id: randomUUID(),
          plan_id: planId,
          repository_id: target.repositoryId,
          status: 'ALREADY_UP_TO_DATE',
          executed_at: Date.now(),
        });
        results.push({ repositoryId: target.repositoryId, name: target.name, status: 'ALREADY_UP_TO_DATE', replayed: false });
        continue;
      }
      const baseCommit = await gh.call('GET', `${repoPath}/git/commits/${encodeURIComponent(target.baseSha)}`);
      const tree = await gh.call('POST', `${repoPath}/git/trees`, {
        base_tree: baseCommit.tree.sha,
        tree: [{ path: 'Dockerfile', mode: '100644', type: 'blob', content: updated }],
      });
      const commit = await gh.call('POST', `${repoPath}/git/commits`, {
        message: `chore(chaski): campaña imagen base [${planId.slice(0, 8)}]`,
        tree: tree.sha,
        parents: [target.baseSha],
      });
      await gh.call('POST', `${repoPath}/git/refs`, {
        ref: `refs/heads/${branchName}`,
        sha: commit.sha,
      });
      const pr = await gh.call('POST', `${repoPath}/pulls`, {
        title: `[Chaski Maintenance] Actualizar imagen base (${planId.slice(0, 8)})`,
        head: branchName,
        base: 'main',
        draft: true,
        body: `Plan \`${planId}\` · Imagen objetivo: \`${plan.image}\`\n\nSin merge automático; requiere revisión y reanálisis.`,
      });
      await db.transaction(async trx => {
        await trx('maintenance_execution').insert({
          id: randomUUID(),
          plan_id: planId,
          repository_id: target.repositoryId,
          branch_name: branchName,
          pr_number: pr.number,
          pr_url: pr.html_url,
          status: 'PR_OPENED',
          executed_at: Date.now(),
        });
        await appendAuditRecord(trx, {
          action: 'maintenance.executed',
          actor: identity.userEntityRef,
          planId,
          repositoryId: target.repositoryId,
          branchName,
          prNumber: pr.number,
          origin: 'REAL_LOCAL',
        });
      });
      results.push({
        repositoryId: target.repositoryId,
        name: target.name,
        status: 'PR_OPENED',
        branchName,
        prNumber: pr.number,
        prUrl: pr.html_url,
        replayed: false,
      });
    } catch (error: any) {
      const code = error instanceof BootstrapError ? error.code : 'EXECUTION_FAILED';
      await db('maintenance_execution')
        .insert({
          id: randomUUID(),
          plan_id: planId,
          repository_id: target.repositoryId,
          status: 'FAILED',
          error_code: code,
          executed_at: Date.now(),
        })
        .onConflict(['plan_id', 'repository_id'])
        .ignore();
      results.push({ repositoryId: target.repositoryId, name: target.name, status: 'FAILED', errorCode: code, replayed: false });
    }
  }

  return {
    planId,
    origin: 'REAL_LOCAL',
    concurrency: 1,
    autoMerge: false,
    results,
  };
}

/**
 * H11.2: Local workload secret rotation (never GitHub PAT or user credentials).
 * Secret value is persisted outside Git; DB and audit chain store only ID, version and non-reversible SHA-256.
 */
export async function rotateWorkloadSecret(
  db: Knex,
  identity: BootstrapIdentity,
  secretsRoot: string,
  serviceName: string,
  verifier?: (nextSecret: string, previousSecret?: string) => Promise<boolean>,
) {
  if (!identity.ownershipEntityRefs.includes('group:default/chaski-operations'))
    throw new BootstrapError(403, 'FORBIDDEN', 'Solo el operador rota credenciales de workload.');
  if (!/^chaski-[a-z0-9][a-z0-9-]{2,60}$/.test(serviceName))
    throw new BootstrapError(400, 'INVALID_SERVICE', 'Nombre de servicio inválido.');

  const prevRow = await db('workload_secret_rotation')
    .where({ service_name: serviceName })
    .orderBy('version', 'desc')
    .first();
  const nextVersion = prevRow ? Number(prevRow.version) + 1 : 1;
  const secretId = prevRow?.secret_id ?? randomUUID();
  const nextSecret = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(nextSecret).digest('hex');

  await fs.mkdir(secretsRoot, { recursive: true });
  const secretFile = path.join(secretsRoot, `${serviceName}.secret.json`);
  let previousSecret: string | undefined;
  try {
    const existing = JSON.parse(await fs.readFile(secretFile, 'utf8'));
    previousSecret = existing.value;
  } catch {
    // First rotation
  }
  await fs.writeFile(
    secretFile,
    JSON.stringify({ secretId, serviceName, version: nextVersion, value: nextSecret, rotatedAt: Date.now() }),
    { mode: 0o600 },
  );

  const verified = verifier ? await verifier(nextSecret, previousSecret) : false;
  const rotatedAt = Date.now();
  await db.transaction(async trx => {
    await trx('workload_secret_rotation').insert({
      id: randomUUID(),
      service_name: serviceName,
      secret_id: secretId,
      version: nextVersion,
      hash_sha256: hash,
      actor_ref: identity.userEntityRef,
      verified,
      rotated_at: rotatedAt,
    });
    await appendAuditRecord(trx, {
      action: 'secret.rotated',
      actor: identity.userEntityRef,
      serviceName,
      secretId,
      version: nextVersion,
      hashSha256: hash,
      verified,
      origin: 'REAL_LOCAL',
    });
  });

  return {
    origin: 'REAL_LOCAL',
    serviceName,
    secretId,
    version: nextVersion,
    hashSha256: hash,
    verified,
    rotatedAt,
    rolloutRequired: true,
  };
}
