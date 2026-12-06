import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { Knex } from 'knex';
import {
  BootstrapError,
  BootstrapIdentity,
  presentBootstrap,
} from './bootstrap';
import { appendAuditRecord } from './evidenceExport';
import type { GithubSettings } from './github';

type FileEntry = {
  path: string;
  mode: '100644';
  type: 'blob';
  content: string;
};

export class GithubClient {
  constructor(private token: string, private request: typeof fetch = fetch) {}
  async call(
    method: string,
    route: string,
    body?: unknown,
    allow404 = false,
  ): Promise<any> {
    const response = await this.request(`https://api.github.com${route}`, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        authorization: `Bearer ${this.token}`,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (allow404 && response.status === 404) return undefined;
    if (!response.ok)
      throw new BootstrapError(
        response.status === 409 ? 409 : 502,
        `GITHUB_HTTP_${response.status}`,
        `GitHub respondió HTTP ${response.status}; operación recuperable con la misma clave.`,
      );
    return response.status === 204 ? undefined : response.json();
  }
}

export async function publishBootstrap(options: {
  database: Knex;
  settings: GithubSettings;
  identity: BootstrapIdentity;
  operationId: string;
  taskId: string;
  root: string;
  register: (url: string) => Promise<void>;
  github?: GithubClient;
}) {
  const { database, settings, identity, operationId, taskId, root, register } =
    options;
  if (!settings.enabled || !settings.token)
    throw new BootstrapError(
      503,
      'SCM_DISABLED',
      'Configura y habilita GitHub antes de publicar.',
    );
  if (typeof taskId !== 'string' || !/^[a-f0-9-]{36}$/.test(taskId))
    throw new BootstrapError(400, 'INVALID_TASK', 'TaskId inválido.');
  const github = options.github ?? new GithubClient(settings.token);
  const outcome = await database.transaction(async trx => {
    // PostgreSQL row lock covers all remote effects; concurrent retries cannot publish twice.
    const row = await trx('bootstrap_operation')
      .where({ id: operationId, actor_ref: identity.userEntityRef })
      .forUpdate()
      .first();
    if (!row)
      throw new BootstrapError(404, 'NOT_FOUND', 'Operación no encontrada.');
    if (
      !identity.ownershipEntityRefs.includes(row.group_ref) ||
      ![
        'group:default/chaski-development',
        'group:default/chaski-operations',
      ].includes(row.group_ref)
    )
      throw new BootstrapError(
        403,
        'OWNER_FORBIDDEN',
        'Grupo propietario no autorizado.',
      );
    if (
      row.owner !== settings.owner?.toLowerCase() ||
      !settings.repoPrefix ||
      !row.name.startsWith(settings.repoPrefix)
    )
      throw new BootstrapError(
        409,
        'SCOPE_CHANGED',
        'El alcance GitHub cambió desde la reserva.',
      );
    const source = path.join(root, 'runtime/generated', taskId);
    const manifest = JSON.parse(
      await fs.readFile(path.join(source, 'chaski-generation.json'), 'utf8'),
    );
    const pkg = JSON.parse(
      await fs.readFile(path.join(source, 'package.json'), 'utf8'),
    );
    if (
      manifest.createdBy !== identity.userEntityRef ||
      manifest.owner !== row.group_ref ||
      pkg.name !== row.name
    )
      throw new BootstrapError(
        403,
        'SOURCE_FORBIDDEN',
        'La tarea generada no pertenece a esta operación.',
      );
    const archetype =
      typeof manifest.archetype === 'string'
        ? manifest.archetype
        : 'microservice';
    if (!['microservice', 'apiops', 'function'].includes(archetype))
      throw new BootstrapError(
        400,
        'UNSAFE_SOURCE',
        'Arquetipo no permitido en la fuente generada.',
      );
    const entries: FileEntry[] = [];
    const readSafeSourceFile = async (file: string) => {
      const stat = await fs.lstat(path.join(source, file));
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 1024 * 1024)
        throw new BootstrapError(
          400,
          'UNSAFE_SOURCE',
          'Archivo no permitido en el servicio.',
        );
      const content = await fs.readFile(path.join(source, file), 'utf8');
      if (
        (settings.token && content.includes(settings.token)) ||
        /(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(
          content,
        )
      )
        throw new BootstrapError(
          400,
          'SENSITIVE_SOURCE',
          'Se detectó una credencial en las fuentes; publicación cancelada.',
        );
      return content;
    };
    // Only filenames present in the trusted skeleton (plus generated catalog-info.yaml) are eligible.
    async function collect(relative = '') {
      for (const item of await fs.readdir(
        path.join(root, 'templates', archetype, 'skeleton', relative),
        { withFileTypes: true },
      )) {
        if (
          [
            'node_modules',
            '.yarn',
            'dist',
            'coverage',
            '.git',
            'chaski',
          ].includes(item.name)
        )
          continue;
        const file = path.posix.join(relative, item.name);
        if (item.isDirectory()) {
          await collect(file);
          continue;
        }
        if (!item.isFile() || item.name.startsWith('.env')) continue;
        const content = await readSafeSourceFile(file);
        entries.push({
          path: file,
          mode: '100644',
          type: 'blob',
          content,
        });
      }
    }
    await collect();
    if (!entries.some(entry => entry.path === 'catalog-info.yaml')) {
      let hasCatalogFile = false;
      try {
        await fs.lstat(path.join(source, 'catalog-info.yaml'));
        hasCatalogFile = true;
      } catch {
        // Minimal unit fixtures may omit catalog-info.yaml; Scaffolder always generates it.
      }
      if (hasCatalogFile) {
        entries.push({
          path: 'catalog-info.yaml',
          mode: '100644',
          type: 'blob',
          content: await readSafeSourceFile('catalog-info.yaml'),
        });
      }
    }
    entries.sort((a, b) => a.path.localeCompare(b.path));
    const sourceHash = createHash('sha256')
      .update(JSON.stringify(entries))
      .digest('hex');
    // A completed operation performs no remote writes on replay: return its result
    // even if the trusted template changed since (e.g. microservice-v1 -> v2).
    if (row.status === 'COMPLETED') return { operation: presentBootstrap(row) };
    if (row.source_hash && row.source_hash !== sourceHash)
      throw new BootstrapError(
        409,
        'SOURCE_CHANGED',
        'El contenido generado cambió; no se puede reutilizar la operación.',
      );
    const update = async (values: Record<string, unknown>) => {
      Object.assign(row, values);
      await trx('bootstrap_operation').where({ id: row.id }).update(values);
    };
    await update({ source_hash: sourceHash });
    const repoPath = `/repos/${row.owner}/${row.name}`;
    const marker = `Chaski bootstrap ${row.id}`;
    try {
      await update({
        status: 'PUBLISHING',
        phase: 'REPOSITORY',
        last_error: null,
      });
      let repo = await github.call('GET', repoPath, undefined, true);
      if (
        repo &&
        (repo.description !== marker ||
          (row.repo_id && String(repo.id) !== row.repo_id))
      )
        throw new BootstrapError(
          409,
          'REPOSITORY_EXISTS',
          'El repositorio ya existe fuera de esta operación; no se modificó.',
        );
      if (!repo) {
        if (row.repo_id)
          throw new BootstrapError(
            409,
            'REPOSITORY_REMOVED',
            'El repositorio registrado ya no existe; requiere revisión.',
          );
        repo = await github.call('POST', `/orgs/${row.owner}/repos`, {
          name: row.name,
          private: row.visibility === 'private',
          description: marker,
          auto_init: true,
        });
      }
      if (
        !['public', 'private'].includes(row.visibility) ||
        repo.owner?.login?.toLowerCase() !== row.owner ||
        repo.private !== (row.visibility === 'private')
      )
        throw new BootstrapError(
          409,
          'REMOTE_SCOPE',
          'Repositorio remoto fuera del alcance o visibilidad de la operación.',
        );
      await update({
        repo_id: String(repo.id),
        remote_url: repo.html_url,
        default_branch: repo.default_branch,
        phase: 'CONTENTS',
      });
      const refPath = `${repoPath}/git/ref/heads/${encodeURIComponent(
        repo.default_branch,
      )}`;
      const head = await github.call('GET', refPath);
      const existing = await github.call(
        'GET',
        `${repoPath}/contents/.chaski-bootstrap.json?ref=${head.object.sha}`,
        undefined,
        true,
      );
      if (existing) {
        const data = JSON.parse(
          Buffer.from(existing.content, 'base64').toString('utf8'),
        );
        if (data.operationId !== row.id || data.sourceHash !== sourceHash)
          throw new BootstrapError(
            409,
            'REMOTE_CHANGED',
            'El repositorio contiene otra publicación.',
          );
        if (row.commit_sha && row.commit_sha !== head.object.sha)
          throw new BootstrapError(
            409,
            'REMOTE_CHANGED',
            'La rama avanzó después del bootstrap.',
          );
        await update({ commit_sha: head.object.sha });
      } else {
        if (row.commit_sha)
          throw new BootstrapError(
            409,
            'REMOTE_CHANGED',
            'No se encuentra el commit de bootstrap registrado.',
          );
        const seed = await github.call(
          'GET',
          `${repoPath}/git/commits/${head.object.sha}`,
        );
        if (seed.parents.length !== 0)
          throw new BootstrapError(
            409,
            'REMOTE_CHANGED',
            'La rama contiene cambios ajenos al bootstrap.',
          );
        const tree = await github.call('POST', `${repoPath}/git/trees`, {
          tree: [
            ...entries,
            {
              path: '.chaski-bootstrap.json',
              mode: '100644',
              type: 'blob',
              content: JSON.stringify({ operationId: row.id, sourceHash }),
            },
          ],
        });
        const commit = await github.call('POST', `${repoPath}/git/commits`, {
          message: `Bootstrap ${row.name} [${row.id}]`,
          tree: tree.sha,
          parents: [head.object.sha],
        });
        await github.call(
          'PATCH',
          `${repoPath}/git/refs/heads/${encodeURIComponent(
            repo.default_branch,
          )}`,
          { sha: commit.sha, force: false },
        );
        await update({ commit_sha: commit.sha });
      }
      await update({ status: 'REGISTERING', phase: 'CATALOG' });
      await register(
        `${repo.html_url}/blob/${row.commit_sha}/catalog-info.yaml`,
      );
      await update({
        status: 'COMPLETED',
        phase: 'COMPLETED',
        last_error: null,
      });
      await appendAuditRecord(trx, {
        action: 'repository.published',
        actor: identity.userEntityRef,
        repositoryId: row.id,
        owner: row.owner,
        name: row.name,
        sha: row.commit_sha,
        visibility: row.visibility,
        origin: 'REAL_LOCAL',
      });
      return { operation: presentBootstrap(row) };
    } catch (error) {
      const failure =
        error instanceof BootstrapError
          ? error
          : new BootstrapError(
              502,
              'PUBLICATION_INTERRUPTED',
              'Publicación interrumpida; reintenta la misma operación.',
            );
      await update({ status: 'PARTIAL', last_error: failure.code });
      // Return instead of throwing inside the transaction: persist recovery progress.
      return { failure };
    }
  });
  if (outcome.failure) throw outcome.failure;
  return outcome.operation;
}
