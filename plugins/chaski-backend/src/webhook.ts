import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import type { Knex } from 'knex';
import { BootstrapError } from './bootstrap';
import { GithubSettings } from './github';
import { lockRow } from './engine';

export async function acceptWebhook(
  database: Knex,
  settings: GithubSettings,
  body: Buffer,
  signature: string | undefined,
  deliveryId: string | undefined,
  event: string | undefined,
) {
  if (
    !settings.enabled ||
    !settings.webhookSecret ||
    settings.webhookSecret.length < 32
  )
    throw new BootstrapError(
      503,
      'WEBHOOK_DISABLED',
      'Webhook local no configurado.',
    );
  if (
    !Buffer.isBuffer(body) ||
    !signature ||
    !/^sha256=[a-f0-9]{64}$/.test(signature)
  )
    throw new BootstrapError(401, 'INVALID_SIGNATURE', 'Firma inválida.');
  const expected = createHmac('sha256', settings.webhookSecret)
    .update(body)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex')))
    throw new BootstrapError(401, 'INVALID_SIGNATURE', 'Firma inválida.');
  if (
    !deliveryId ||
    !/^[a-zA-Z0-9-]{8,128}$/.test(deliveryId) ||
    event !== 'pull_request'
  )
    throw new BootstrapError(
      400,
      'INVALID_DELIVERY',
      'Evento o identificador no permitido.',
    );
  let payload: any;
  try {
    payload = JSON.parse(body.toString('utf8'));
  } catch {
    throw new BootstrapError(400, 'INVALID_JSON', 'JSON inválido.');
  }
  if (!payload || typeof payload !== 'object')
    throw new BootstrapError(400, 'INVALID_JSON', 'Evento inválido.');
  const repo = payload.repository;
  if (
    !repo ||
    typeof repo.name !== 'string' ||
    typeof repo.owner?.login !== 'string' ||
    repo.owner.login.toLowerCase() !== settings.owner?.toLowerCase() ||
    !settings.repoPrefix ||
    !repo.name.startsWith(settings.repoPrefix)
  )
    throw new BootstrapError(404, 'NOT_MANAGED', 'Repositorio no gestionado.');
  const row = await database('bootstrap_operation')
    .where({
      status: 'COMPLETED',
      repo_id: String(repo.id),
      owner: repo.owner.login.toLowerCase(),
      name: repo.name,
    })
    .first();
  if (!row)
    throw new BootstrapError(404, 'NOT_MANAGED', 'Repositorio no gestionado.');
  const hash = createHash('sha256').update(body).digest('hex');
  return database.transaction(async trx => {
    await trx('github_cursor')
      .insert({ repository_id: row.id })
      .onConflict('repository_id')
      .ignore();
    const cursor = await lockRow(
      trx('github_cursor').where({ repository_id: row.id }),
      database,
    ).first();
    const previous = await trx('github_webhook_receipt')
      .where({ delivery_id: deliveryId })
      .first();
    if (previous) {
      if (previous.body_hash !== hash || previous.repository_id !== row.id)
        throw new BootstrapError(
          409,
          'DELIVERY_CONFLICT',
          'Identificador reutilizado con otro contenido.',
        );
      return { accepted: true, replayed: true };
    }
    await trx('github_webhook_receipt').insert({
      delivery_id: deliveryId,
      repository_id: row.id,
      body_hash: hash,
      received_at: Date.now(),
    });
    // Reconcile authoritative state; signed payloads cannot forge roles or bypass backoff.
    await trx('github_cursor')
      .where({ repository_id: row.id })
      .update({
        etag: null,
        ...(['READY', 'PENDING'].includes(cursor.status)
          ? { next_attempt_at: 0 }
          : {}),
      });
    return { accepted: true, replayed: false };
  });
}
