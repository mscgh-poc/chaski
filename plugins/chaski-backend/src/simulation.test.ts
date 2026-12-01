import knex, { Knex } from 'knex';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { reserveBootstrap } from './bootstrap';
import { createSimulation, simulationEvidence } from './simulation';

describe('persisted simulated runs and evidence', () => {
  let db: Knex;
  let root: string;
  let repositoryId: string;
  const identity = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'chaski-sim-'));
    db = knex({
      client: 'better-sqlite3',
      connection: { filename: path.join(root, 'db.sqlite') },
      useNullAsDefault: true,
    });
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    repositoryId = (
      await reserveBootstrap(
        db,
        { enabled: false, owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
        identity,
        'simulation-repo',
        {
          name: 'chaski-demo-sim',
          groupOwner: identity.ownershipEntityRefs[0],
        },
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
  it('persists scenarios without allowing real deployment and chains audit', async () => {
    let previous = '0'.repeat(64);
    for (const scenario of ['success', 'failure', 'error']) {
      const run = await createSimulation(
        db,
        root,
        identity,
        `scenario-${scenario}`,
        { repositoryId, scenario },
      );
      expect(run.origin).toBe('SIMULATED');
      expect(run.deploymentAllowed).toBe(false);
      expect(
        (await simulationEvidence(db, root, identity, run.id)).manifest.origin,
      ).toBe('SIMULATED');
    }
    for (const row of await db('simulation_audit').orderBy('sequence')) {
      expect(row.previous_hash).toBe(previous);
      expect(row.record_hash).toBe(
        createHash('sha256').update(previous).update(row.record).digest('hex'),
      );
      previous = row.record_hash;
    }
  });
  it('deduplicates and rejects conflicts, unauthorized reads and tampering', async () => {
    const input = { repositoryId, scenario: 'success' };
    const run = await createSimulation(
      db,
      root,
      identity,
      'simulation-001',
      input,
    );
    expect(
      (await createSimulation(db, root, identity, 'simulation-001', input)).id,
    ).toBe(run.id);
    expect(await db('simulation_audit')).toHaveLength(1);
    await expect(
      createSimulation(db, root, identity, 'simulation-001', {
        ...input,
        scenario: 'error',
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      simulationEvidence(
        db,
        root,
        { userEntityRef: 'user:default/viewer', ownershipEntityRefs: [] },
        run.id,
      ),
    ).rejects.toMatchObject({ status: 404 });
    await writeFile(path.join(root, run.bundle_id, 'report.json'), 'tampered');
    await expect(
      simulationEvidence(db, root, identity, run.id),
    ).rejects.toMatchObject({ code: 'INTEGRITY_FAILED' });
  });
});
