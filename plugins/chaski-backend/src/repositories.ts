import type { Knex } from 'knex';
import {
  BootstrapError,
  BootstrapIdentity,
  presentBootstrap,
} from './bootstrap';
import { GithubSettings } from './github';
import { GithubClient } from './publish';

export function accessibleRepositories(
  database: Knex,
  identity: BootstrapIdentity,
) {
  const query = database('bootstrap_operation')
    .where({ status: 'COMPLETED' })
    .whereNotNull('commit_sha');
  if (
    !identity.ownershipEntityRefs.includes('group:default/chaski-operations')
  ) {
    query.where(builder =>
      builder
        .where({ actor_ref: identity.userEntityRef })
        .orWhereIn('group_ref', identity.ownershipEntityRefs),
    );
  }
  return query;
}

export async function listRepositories(
  database: Knex,
  identity: BootstrapIdentity,
  cursor?: string,
) {
  const query = accessibleRepositories(database, identity)
    .orderBy('id')
    .limit(31);
  if (cursor) {
    if (!/^[a-f0-9-]{36}$/.test(cursor))
      throw new BootstrapError(400, 'INVALID_CURSOR', 'Cursor inválido.');
    query.where('id', '>', cursor);
  }
  const rows = await query;
  return {
    items: rows.slice(0, 30).map(presentBootstrap),
    nextCursor: rows.length > 30 ? rows[29].id : null,
  };
}

export function verifiedReviewProtection(protection: any) {
  return (
    protection?.required_pull_request_reviews
      ?.required_approving_review_count >= 1 &&
    protection.required_pull_request_reviews.dismiss_stale_reviews === true &&
    protection.enforce_admins?.enabled === true &&
    protection.allow_force_pushes?.enabled === false &&
    protection.allow_deletions?.enabled === false
  );
}

export async function repositoryProtection(
  database: Knex,
  identity: BootstrapIdentity,
  id: string,
  settings: GithubSettings,
  client?: GithubClient,
) {
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new BootstrapError(404, 'NOT_FOUND', 'Repositorio no encontrado.');
  const row = await accessibleRepositories(database, identity)
    .where({ id })
    .first();
  if (!row)
    throw new BootstrapError(404, 'NOT_FOUND', 'Repositorio no encontrado.');
  const result = {
    checkedAt: new Date().toISOString(),
    qualityGate: 'NOT_REQUIRED',
    requiredContexts: [] as string[],
    status: 'PENDING',
    reason: 'GitHub no está habilitado.',
  };
  if (!settings.enabled || !settings.token) return result;
  if (
    row.owner !== settings.owner?.toLowerCase() ||
    !settings.repoPrefix ||
    !row.name.startsWith(settings.repoPrefix)
  )
    return {
      ...result,
      status: 'UNAVAILABLE',
      reason: 'Repositorio fuera del alcance configurado.',
    };
  const github = client ?? new GithubClient(settings.token);
  try {
    const repo = await github.call('GET', `/repos/${row.owner}/${row.name}`);
    if (String(repo.id) !== row.repo_id)
      return {
        ...result,
        status: 'UNAVAILABLE',
        reason: 'La identidad del repositorio remoto cambió.',
      };
    const protection = await github.call(
      'GET',
      `/repos/${row.owner}/${row.name}/branches/${encodeURIComponent(
        repo.default_branch,
      )}/protection`,
      undefined,
      true,
    );
    if (!protection)
      return {
        ...result,
        reason: 'La rama aún no tiene protección configurada.',
      };
    const verified = verifiedReviewProtection(protection);
    const requiredContexts = protection.required_status_checks?.contexts ?? [];
    const gateRequired = requiredContexts.includes('chaski/quality-gate');
    return {
      ...result,
      status: verified ? 'VERIFIED' : 'PENDING',
      branch: repo.default_branch,
      requiredContexts,
      qualityGate: gateRequired ? 'REQUIRED' : 'NOT_REQUIRED',
      reason: verified
        ? gateRequired
          ? 'Revisión humana y gate de calidad obligatorios en GitHub.'
          : 'Revisión humana obligatoria en GitHub.'
        : 'La regla actual no satisface todos los controles de revisión.',
    };
  } catch (error) {
    return {
      ...result,
      status: 'UNAVAILABLE',
      reason:
        error instanceof BootstrapError ? error.code : 'GITHUB_NETWORK_ERROR',
    };
  }
}
