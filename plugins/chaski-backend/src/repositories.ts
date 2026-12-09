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

export async function pullRequestReview(
  database: Knex,
  identity: BootstrapIdentity,
  settings: GithubSettings,
  repositoryId: string,
  number: number,
  client?: GithubClient,
) {
  if (
    !/^[a-f0-9-]{36}$/.test(repositoryId) ||
    !Number.isSafeInteger(number) ||
    number < 1
  )
    throw new BootstrapError(
      400,
      'INVALID_PULL_REQUEST',
      'Pull request inválido.',
    );
  const repository = await accessibleRepositories(database, identity)
    .where({ id: repositoryId })
    .first();
  if (!repository)
    throw new BootstrapError(404, 'NOT_FOUND', 'Pull request no encontrado.');
  if (!settings.enabled || !settings.token)
    throw new BootstrapError(
      503,
      'GITHUB_DISABLED',
      'GitHub no está habilitado.',
    );
  if (
    repository.owner !== settings.owner?.toLowerCase() ||
    !settings.repoPrefix ||
    !repository.name.startsWith(settings.repoPrefix)
  )
    throw new BootstrapError(404, 'NOT_FOUND', 'Pull request no encontrado.');

  const github = client ?? new GithubClient(settings.token);
  const route = `/repos/${encodeURIComponent(
    repository.owner,
  )}/${encodeURIComponent(repository.name)}`;
  const pull = await github.call('GET', `${route}/pulls/${number}`);
  if (
    String(pull.base?.repo?.id) !== String(repository.repo_id) ||
    pull.number !== number ||
    !/^[a-f0-9]{40}$/.test(String(pull.head?.sha ?? ''))
  )
    throw new BootstrapError(404, 'NOT_FOUND', 'Pull request no encontrado.');

  const [commits, files] = await Promise.all([
    github.call('GET', `${route}/pulls/${number}/commits?per_page=100`),
    github.call('GET', `${route}/pulls/${number}/files?per_page=100`),
  ]);
  if (!Array.isArray(commits) || !Array.isArray(files))
    throw new BootstrapError(
      502,
      'INVALID_GITHUB_RESPONSE',
      'GitHub devolvió datos de PR inválidos.',
    );

  const headRepositoryId = pull.head?.repo?.id
    ? String(pull.head.repo.id)
    : null;
  const changedFiles = files.slice(0, 30);
  return {
    number: pull.number,
    title: String(pull.title ?? '').slice(0, 300),
    body: String(pull.body ?? '').slice(0, 4000),
    url: `https://github.com/${encodeURIComponent(
      repository.owner,
    )}/${encodeURIComponent(repository.name)}/pull/${number}`,
    state: pull.state === 'open' ? 'open' : 'closed',
    author: String(pull.user?.login ?? '').slice(0, 80),
    repository: {
      name: repository.name,
      owner: repository.owner,
      url: `https://github.com/${encodeURIComponent(
        repository.owner,
      )}/${encodeURIComponent(repository.name)}`,
    },
    createdAt: pull.created_at,
    updatedAt: pull.updated_at,
    head: {
      ref: String(pull.head?.ref ?? '').slice(0, 250),
      sha: String(pull.head?.sha ?? ''),
      repositoryId: headRepositoryId,
    },
    base: {
      ref: String(pull.base?.ref ?? '').slice(0, 250),
      sha: String(pull.base?.sha ?? ''),
    },
    sameRepository: headRepositoryId === String(repository.repo_id),
    commitCount: Number(pull.commits) || commits.length,
    commits: commits.slice(0, 100).map((commit: any) => ({
      sha: String(commit.sha ?? ''),
      message: String(commit.commit?.message ?? '').slice(0, 500),
      author: String(
        commit.author?.login ?? commit.commit?.author?.name ?? '',
      ).slice(0, 100),
    })),
    commitsTruncated: commits.length > 100,
    changedFiles: files.length,
    files: changedFiles.map((file: any) => ({
      name: String(file.filename ?? '').slice(0, 500),
      status: String(file.status ?? '').slice(0, 30),
      additions: Number(file.additions) || 0,
      deletions: Number(file.deletions) || 0,
      patchTruncated:
        typeof file.patch === 'string' && file.patch.length > 1200,
      patch: typeof file.patch === 'string' ? file.patch.slice(0, 1200) : '',
    })),
    filesTruncated: files.length > changedFiles.length,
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
