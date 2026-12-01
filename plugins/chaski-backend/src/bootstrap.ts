import { createHash, randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import type { GithubSettings } from './github';

/**
 * Template version for new reservations. v2 hardens the runtime image (D020);
 * existing operations keep the version they were created with.
 */
export const CURRENT_TEMPLATE_VERSION = 'microservice-v2';

export interface BootstrapIdentity {
  userEntityRef: string;
  ownershipEntityRefs: string[];
}
export class BootstrapError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function reserveBootstrap(
  database: Knex,
  settings: GithubSettings,
  identity: BootstrapIdentity,
  key: string | undefined,
  input: unknown,
) {
  const allowed = [
    'group:default/chaski-development',
    'group:default/chaski-operations',
  ];
  if (!allowed.some(group => identity.ownershipEntityRefs.includes(group))) {
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Tu rol no permite preparar publicaciones.',
    );
  }
  if (!key || !/^[a-zA-Z0-9_-]{8,128}$/.test(key)) {
    throw new BootstrapError(
      400,
      'INVALID_KEY',
      'Idempotency-Key requiere entre 8 y 128 letras, números, guiones o guiones bajos.',
    );
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BootstrapError(
      400,
      'INVALID_INPUT',
      'Se requiere nombre y grupo propietario.',
    );
  }
  const body = input as Record<string, unknown>;
  if (
    Object.keys(body).some(field => !['name', 'groupOwner'].includes(field)) ||
    typeof body.name !== 'string' ||
    typeof body.groupOwner !== 'string' ||
    body.name.length > 48 ||
    !/^chaski-[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(body.name)
  ) {
    throw new BootstrapError(
      400,
      'INVALID_INPUT',
      'Nombre inválido o campos no permitidos.',
    );
  }
  if (
    !allowed.includes(body.groupOwner) ||
    !identity.ownershipEntityRefs.includes(body.groupOwner)
  ) {
    throw new BootstrapError(
      403,
      'OWNER_FORBIDDEN',
      'El servicio debe pertenecer a un grupo propio autorizado.',
    );
  }
  if (
    !settings.owner ||
    !settings.repoPrefix ||
    !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(settings.owner) ||
    !/^chaski-[a-z0-9-]*$/.test(settings.repoPrefix)
  ) {
    throw new BootstrapError(
      503,
      'SCM_NOT_CONFIGURED',
      'Falta configurar organización y prefijo válidos.',
    );
  }
  if (
    !body.name.startsWith(settings.repoPrefix) ||
    body.name === settings.repoPrefix
  ) {
    throw new BootstrapError(
      400,
      'PREFIX_FORBIDDEN',
      'Nombre fuera del prefijo autorizado.',
    );
  }
  const request = {
    owner: settings.owner.toLowerCase(),
    name: body.name,
    groupOwner: body.groupOwner,
    templateVersion: CURRENT_TEMPLATE_VERSION,
  };
  const requestHash = (templateVersion: string) =>
    createHash('sha256')
      .update(JSON.stringify({ ...request, templateVersion }))
      .digest('hex');
  const hash = requestHash(request.templateVersion);
  // A unique index arbitrates concurrent requests; do not use check-then-insert.
  const row = {
    id: randomUUID(),
    actor_ref: identity.userEntityRef,
    idempotency_key: key,
    request_hash: hash,
    owner: request.owner,
    name: request.name,
    group_ref: request.groupOwner,
    template_version: request.templateVersion,
    visibility: 'public',
    status: 'REQUESTED',
    phase: 'AWAITING_PUBLICATION',
  };
  await database('bootstrap_operation').insert(row).onConflict().ignore();
  const saved = await database('bootstrap_operation')
    .where({ actor_ref: identity.userEntityRef, idempotency_key: key })
    .first();
  // A replay keeps the template version recorded when the key was first used.
  if (!saved || saved.request_hash !== requestHash(saved.template_version)) {
    throw new BootstrapError(
      409,
      'BOOTSTRAP_CONFLICT',
      'Clave reutilizada con otros datos o nombre ya reservado.',
    );
  }
  return { operation: presentBootstrap(saved), replayed: saved.id !== row.id };
}

export function presentBootstrap(row: Record<string, string>) {
  return {
    id: row.id,
    owner: row.owner,
    name: row.name,
    groupOwner: row.group_ref,
    templateVersion: row.template_version,
    visibility: row.visibility,
    status: row.status,
    phase: row.phase,
    createdAt: row.created_at,
    published: Boolean(row.commit_sha),
    remoteUrl: row.remote_url ?? null,
    commitSha: row.commit_sha ?? null,
    lastError: row.last_error ?? null,
    message:
      row.status === 'COMPLETED'
        ? 'Repositorio publicado y ubicación registrada en el catálogo.'
        : 'Operación pendiente; consulta la fase antes de reintentar.',
  };
}

export async function readBootstrap(
  database: Knex,
  id: string,
  identity: BootstrapIdentity,
) {
  const row = await database('bootstrap_operation')
    .where({ id, actor_ref: identity.userEntityRef })
    .first();
  if (!row)
    throw new BootstrapError(404, 'NOT_FOUND', 'Operación no encontrada.');
  return presentBootstrap(row);
}
