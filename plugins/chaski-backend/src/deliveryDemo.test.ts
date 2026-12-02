import knex, { Knex } from 'knex';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { reserveBootstrap } from './bootstrap';
import { createSimulation } from './simulation';
import { createDeliveryDemo, advanceDeliveryDemo } from './deliveryDemo';
import { auditSnapshot } from './evidenceExport';
import { planMaintenance } from './maintenance';

describe('delivery scenarios, never real deployments', () => {
  let db: Knex;
  let root: string;
  let run: any;
  const dev = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  const approver = {
    userEntityRef: 'user:default/approver',
    ownershipEntityRefs: ['group:default/chaski-approvers'],
  };
  const operator = {
    userEntityRef: 'user:default/operator',
    ownershipEntityRefs: ['group:default/chaski-operations'],
  };
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'delivery-demo-'));
    db = knex({
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    });
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    const repo = await reserveBootstrap(
      db,
      { enabled: false, owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
      dev,
      'delivery-repo',
      { name: 'chaski-demo-delivery', groupOwner: dev.ownershipEntityRefs[0] },
    );
    await db('bootstrap_operation')
      .where({ id: repo.operation.id })
      .update({ status: 'COMPLETED', commit_sha: 'a'.repeat(40) });
    run = await createSimulation(db, root, dev, 'delivery-source', {
      repositoryId: repo.operation.id,
      scenario: 'success',
    });
  });
  afterEach(async () => {
    await db.destroy();
    await rm(root, { recursive: true, force: true });
  });
  const step = (row: any, action: string, identity = dev, extra = {}) =>
    advanceDeliveryDemo(db, identity, row.id, {
      action,
      revision: row.revision,
      ...extra,
    });
  it('preserves idempotency, blocks DAST-less promotion and enforces distinct approval', async () => {
    let row = await createDeliveryDemo(db, root, dev, 'delivery-key', run.id);
    expect(
      (await createDeliveryDemo(db, root, dev, 'delivery-key', run.id)).id,
    ).toBe(row.id);
    expect(row).toMatchObject({
      origin: 'SIMULATED',
      deploymentAllowed: false,
      runtimeUrl: null,
    });
    row = await step(row, 'reconcile');
    row = await step(row, 'healthy');
    await expect(step(row, 'qa')).rejects.toMatchObject({
      code: 'PROMOTION_BLOCKED',
    });
    row = await step(row, 'dast-pass');
    row = await step(row, 'qa');
    expect(row.dast).toBe('NOT_EXECUTED');
    row = await step(row, 'healthy');
    row = await step(row, 'dast-pass');
    row = await step(row, 'request-production');
    await expect(
      step(
        row,
        'approve',
        {
          ...dev,
          ownershipEntityRefs: [
            ...dev.ownershipEntityRefs,
            ...approver.ownershipEntityRefs,
          ],
        },
        { subjectDigest: row.subject_digest },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_APPROVAL' });
    await expect(
      step(row, 'approve', approver, { subjectDigest: 'bad' }),
    ).rejects.toMatchObject({ code: 'INVALID_APPROVAL' });
    const approved = await step(row, 'approve', approver, {
      subjectDigest: row.subject_digest,
    });
    expect(approved.environment).toBe('prod-local');
    await expect(
      step(row, 'approve', approver, { subjectDigest: row.subject_digest }),
    ).rejects.toMatchObject({ code: 'STALE_REVISION' });
    expect((await auditSnapshot(db, operator)).verified).toBe(true);
    expect(
      await db('evidence_hold').where({ run_id: run.id }).first(),
    ).toBeDefined();
  });
  it('escalates once without a previous healthy release and rejects viewers', async () => {
    let row = await createDeliveryDemo(db, root, dev, 'incident-key', run.id);
    row = await step(row, 'reconcile');
    row = await step(row, 'failure');
    row = await step(row, 'failure');
    row = await step(row, 'failure');
    expect(row.state).toBe('ESCALATED');
    await expect(step(row, 'failure')).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });
    await expect(
      step(row, 'healthy', {
        userEntityRef: 'user:default/viewer',
        ownershipEntityRefs: [],
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('persists a two-repository maintenance snapshot without remote writes', async () => {
    const second = await reserveBootstrap(
      db,
      { enabled: false, owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
      dev,
      'maintenance-repo',
      {
        name: 'chaski-demo-maintenance',
        groupOwner: dev.ownershipEntityRefs[0],
      },
    );
    await db('bootstrap_operation')
      .where({ id: second.operation.id })
      .update({ status: 'COMPLETED', commit_sha: 'b'.repeat(40) });
    const input = {
      repositoryIds: [run.repository_id, second.operation.id],
      image: `node@sha256:${'c'.repeat(64)}`,
    };
    const plan = await planMaintenance(db, operator, 'maintenance-key', input);
    expect(plan.targets).toHaveLength(2);
    expect(plan).toMatchObject({ dryRun: true, executionAvailable: false });
    expect(
      (await planMaintenance(db, operator, 'maintenance-key', input)).id,
    ).toBe(plan.id);
    await expect(
      planMaintenance(db, operator, 'maintenance-key', {
        ...input,
        image: `node@sha256:${'d'.repeat(64)}`,
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      planMaintenance(db, dev, 'maintenance-key', input),
    ).rejects.toMatchObject({ status: 403 });
  });
});
