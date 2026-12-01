import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { visibleSimulations, simulationEvidence } from './simulation';
import { lockRow } from './engine';

const sha = (value: Buffer | string) =>
  createHash('sha256').update(value).digest('hex');
function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
/** ZIP STORE, UTF-8, fixed timestamp; deterministic and no compression dependency. */
export function zipFiles(files: Record<string, Buffer>) {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const name of Object.keys(files).sort()) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(name))
      throw new Error('Unsafe ZIP name');
    const filename = Buffer.from(name);
    const data = files[name];
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x800, 6);
    header.writeUInt16LE(33, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(filename.length, 26);
    const index = Buffer.alloc(46);
    index.writeUInt32LE(0x02014b50, 0);
    index.writeUInt16LE(20, 4);
    index.writeUInt16LE(20, 6);
    index.writeUInt16LE(0x800, 8);
    index.writeUInt16LE(33, 14);
    index.writeUInt32LE(crc, 16);
    index.writeUInt32LE(data.length, 20);
    index.writeUInt32LE(data.length, 24);
    index.writeUInt16LE(filename.length, 28);
    index.writeUInt32LE(offset, 42);
    local.push(header, filename, data);
    central.push(index, filename);
    offset += header.length + filename.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
export async function exportEvidence(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  id: string,
) {
  return db.transaction(async trx => {
    await lockRow(trx('simulation_audit_head').where({ id: 1 }), trx).first();
    const receipt = await simulationEvidence(trx, root, identity, id);
    const row = await visibleSimulations(trx, identity).where({ id }).first();
    if (row.purged_at)
      throw new BootstrapError(
        410,
        'PURGED',
        'Evidencia purgada por retención.',
      );
    const files: Record<string, Buffer> = {};
    for (const file of [
      { name: 'manifest.json', sha256: row.manifest_hash },
      ...receipt.manifest.files,
    ]) {
      const target = path.join(root, row.bundle_id, file.name);
      const stat = await fs.lstat(target);
      if (!stat.isFile() || stat.isSymbolicLink())
        throw new BootstrapError(409, 'INTEGRITY_FAILED', 'Archivo inseguro.');
      const bytes = await fs.readFile(target);
      if (sha(bytes) !== file.sha256)
        throw new BootstrapError(409, 'INTEGRITY_FAILED', 'Archivo alterado.');
      files[file.name] = bytes;
    }
    const zip = zipFiles(files);
    const zipHash = sha(zip);
    if (row.zip_hash && row.zip_hash !== zipHash)
      throw new BootstrapError(
        409,
        'INTEGRITY_FAILED',
        'ZIP diferente del registrado.',
      );
    await trx('simulation_run').where({ id }).update({ zip_hash: zipHash });
    return { zip, zipHash, manifestHash: row.manifest_hash };
  });
}
export function requireOperator(identity: BootstrapIdentity) {
  if (!identity.ownershipEntityRefs.includes('group:default/chaski-operations'))
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Solo el operador administra evidencias.',
    );
}
export async function auditSnapshot(db: Knex, identity: BootstrapIdentity) {
  requireOperator(identity);
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const records = await trx('simulation_audit').orderBy('sequence');
    let previous = '0'.repeat(64);
    let sequence = 0;
    for (const row of records) {
      if (
        row.sequence !== ++sequence ||
        row.previous_hash !== previous ||
        sha(previous + row.record) !== row.record_hash
      )
        throw new BootstrapError(
          409,
          'AUDIT_INTEGRITY_FAILED',
          'Cadena de auditoría inválida.',
        );
      previous = row.record_hash;
    }
    if (head.sequence !== sequence || head.hash !== previous)
      throw new BootstrapError(
        409,
        'AUDIT_INTEGRITY_FAILED',
        'Cabecera de auditoría inválida.',
      );
    return { scope: 'simulation', head, records, verified: true };
  });
}
export async function retentionPlan(
  db: Knex,
  identity: BootstrapIdentity,
  days = 30,
) {
  requireOperator(identity);
  if (!Number.isInteger(days) || days < 1 || days > 3650)
    throw new BootstrapError(
      400,
      'INVALID_RETENTION',
      'Retención entre 1 y 3650 días.',
    );
  const rows = await db('simulation_run')
    .whereNull('purged_at')
    .where('created_at', '<', Date.now() - days * 86400000)
    .whereNotIn('id', db('evidence_hold').select('run_id'))
    .select('id', 'bundle_id', 'created_at');
  return { days, candidates: rows, automaticDeletion: false };
}
export async function holdEvidence(
  db: Knex,
  identity: BootstrapIdentity,
  id: string,
  reason: string,
) {
  requireOperator(identity);
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.length > 200
  )
    throw new BootstrapError(
      400,
      'INVALID_HOLD',
      'Referencia de protección inválida.',
    );
  return db.transaction(async trx => {
    await lockRow(trx('simulation_audit_head').where({ id: 1 }), trx).first();
    const row = await trx('simulation_run').where({ id }).first();
    if (!row || row.purged_at)
      throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no disponible.');
    await trx('evidence_hold')
      .insert({ run_id: id, reason })
      .onConflict('run_id')
      .ignore();
    return { protected: true };
  });
}
export async function purgeEvidence(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  id: string,
  days: number,
) {
  requireOperator(identity);
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const plan = await retentionPlan(trx, identity, days);
    const row = await trx('simulation_run').where({ id }).first();
    if (!row)
      throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
    if (!row.purged_at && !plan.candidates.some(r => r.id === id))
      throw new BootstrapError(
        409,
        'RETENTION_PROTECTED',
        'Evidencia protegida o no vencida.',
      );
    if (!/^[a-f0-9-]{36}$/.test(row.bundle_id))
      throw new BootstrapError(409, 'UNSAFE_PATH', 'ID de bundle inválido.');
    const resolvedRoot = await fs.realpath(root);
    const directory = path.join(resolvedRoot, row.bundle_id);
    try {
      const stat = await fs.lstat(directory);
      if (
        stat.isSymbolicLink() ||
        !stat.isDirectory() ||
        (await fs.realpath(directory)) !== directory
      )
        throw new BootstrapError(409, 'UNSAFE_PATH', 'Directorio inseguro.');
      await fs.rm(directory, { recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (!row.purged_at) {
      const now = Date.now();
      const record = JSON.stringify({
        sequence: head.sequence + 1,
        action: 'evidence.purged',
        runId: id,
        actor: identity.userEntityRef,
        timestamp: now,
        origin: 'SIMULATED',
      });
      const hash = sha(head.hash + record);
      await trx('simulation_audit').insert({
        sequence: head.sequence + 1,
        previous_hash: head.hash,
        record_hash: hash,
        record,
      });
      await trx('simulation_audit_head')
        .where({ id: 1 })
        .update({ sequence: head.sequence + 1, hash });
      await trx('simulation_run').where({ id }).update({ purged_at: now });
    }
    return { purged: true, id };
  });
}
