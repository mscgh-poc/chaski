import knex, { Knex } from 'knex';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { reserveBootstrap } from './bootstrap';
import { createSimulation, simulationEvidence } from './simulation';
import {
  exportEvidence,
  auditSnapshot,
  retentionPlan,
  holdEvidence,
  purgeEvidence,
} from './evidenceExport';

describe('H07 exports, audit and explicit retention', () => {
  let db: Knex;
  let root: string;
  let repositoryId: string;
  const dev = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  const operator = {
    userEntityRef: 'user:default/operator',
    ownershipEntityRefs: ['group:default/chaski-operations'],
  };
  const connect = () =>
    knex({
      client: 'better-sqlite3',
      connection: { filename: path.join(root, 'test.db') },
      useNullAsDefault: true,
    });
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'chaski-export-'));
    db = connect();
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    repositoryId = (
      await reserveBootstrap(
        db,
        { enabled: false, owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
        dev,
        'export-repo-01',
        { name: 'chaski-demo-export', groupOwner: dev.ownershipEntityRefs[0] },
      )
    ).operation.id;
    await db('bootstrap_operation')
      .where({ id: repositoryId })
      .update({ status: 'COMPLETED', commit_sha: 'a'.repeat(40) });
  });
  afterEach(async () => {
    await db.destroy();
    await rm(root, { recursive: true, force: true });
  });
  const run = (scenario = 'success') =>
    createSimulation(db, root, dev, `export-${scenario}`, {
      repositoryId,
      scenario,
    });
  it('exports stable ZIP and recovers after reconnection; detects modified report', async () => {
    const r = await run();
    const first = await exportEvidence(db, root, dev, r.id);
    expect(first.zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(first.zipHash).toBe(
      createHash('sha256').update(first.zip).digest('hex'),
    );
    await db.destroy();
    db = connect();
    expect(
      (await exportEvidence(db, root, dev, r.id)).zip.equals(first.zip),
    ).toBe(true);
    await writeFile(path.join(root, r.bundle_id, 'report.json'), 'modified');
    await expect(exportEvidence(db, root, dev, r.id)).rejects.toMatchObject({
      code: 'INTEGRITY_FAILED',
    });
  });
  it('rejects unauthorized export and corrupted audit', async () => {
    const r = await run();
    const viewer = {
      userEntityRef: 'user:default/viewer',
      ownershipEntityRefs: [],
    };
    await expect(exportEvidence(db, root, viewer, r.id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(auditSnapshot(db, viewer)).rejects.toMatchObject({
      status: 403,
    });
    expect((await auditSnapshot(db, operator)).verified).toBe(true);
    await db('simulation_audit')
      .where({ sequence: 1 })
      .update({ record: '{}' });
    await expect(auditSnapshot(db, operator)).rejects.toMatchObject({
      code: 'AUDIT_INTEGRITY_FAILED',
    });
  });
  it('requires operator and expiration, preserves holds and audit, and allows idempotent purge', async () => {
    const old = await run();
    const held = await run('failure');
    await expect(
      purgeEvidence(db, root, dev, old.id, 30),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      purgeEvidence(db, root, operator, old.id, 30),
    ).rejects.toMatchObject({ status: 409 });
    await db('simulation_run').update({
      created_at: Date.now() - 40 * 86400000,
    });
    await holdEvidence(db, operator, held.id, 'release:demo-pinned');
    expect(
      (await retentionPlan(db, operator, 30)).candidates.map(r => r.id),
    ).toEqual([old.id]);
    await expect(
      purgeEvidence(db, root, operator, held.id, 30),
    ).rejects.toMatchObject({ code: 'RETENTION_PROTECTED' });
    await purgeEvidence(db, root, operator, old.id, 30);
    await purgeEvidence(db, root, operator, old.id, 30);
    await expect(
      simulationEvidence(db, root, dev, old.id),
    ).rejects.toMatchObject({ status: 410 });
    expect((await auditSnapshot(db, operator)).records).toHaveLength(3);
    expect((await simulationEvidence(db, root, dev, held.id)).origin).toBe(
      'SIMULATED',
    );
  });
});
