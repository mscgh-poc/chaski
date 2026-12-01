import knex, { Knex } from 'knex';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { reserveBootstrap } from './bootstrap';
import {
  claimWork,
  completeContractJob,
  deliverEvent,
  failWork,
  heartbeatWork,
  ingestPullRequest,
  retryDelivery,
  runEngine,
} from './engine';

describe('durable engine with real SQL and isolated event fixtures', () => {
  let db: Knex;
  let root: string;
  let repoId: string;
  const identity = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  const pr = {
    number: 1,
    headSha: 'a'.repeat(40),
    baseSha: 'b'.repeat(40),
    mergeSha: null,
    state: 'open' as const,
    updatedAt: '2026-11-30T10:00:00Z',
  };
  const connect = () =>
    knex({
      client: 'better-sqlite3',
      connection: { filename: path.join(root, 'engine.db') },
      useNullAsDefault: true,
    });
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'chaski-engine-'));
    db = connect();
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    repoId = (
      await reserveBootstrap(
        db,
        { enabled: false, owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
        identity,
        'engine-test-01',
        {
          name: 'chaski-demo-engine',
          groupOwner: identity.ownershipEntityRefs[0],
        },
      )
    ).operation.id;
  });
  afterEach(async () => {
    await db.destroy();
    await rm(root, { recursive: true, force: true });
  });
  const ingest = () =>
    db.transaction(trx => ingestPullRequest(trx, repoId, pr, false));
  it('atomically accepts event/outbox and survives a crash before consumption', async () => {
    await expect(
      db.transaction(async trx => {
        await ingestPullRequest(trx, repoId, pr, false);
        throw new Error('crash');
      }),
    ).rejects.toThrow('crash');
    expect(await db('domain_event')).toHaveLength(0);
    expect(await db('outbox_delivery')).toHaveLength(0);
    await ingest();
    await db.destroy();
    db = connect();
    await runEngine(db);
    await ingest();
    await runEngine(db);
    expect(await db('domain_event')).toHaveLength(1);
    expect(await db('engine_job').whereNull('capability')).toHaveLength(1);
    expect(await db('engine_job').whereNull('capability').first()).toMatchObject({
      state: 'SUCCEEDED',
    });
  });
  it('claims once, replaces expired leases, rejects late outcomes and renews heartbeat', async () => {
    await ingest();
    const [a, b] = await Promise.all([
      claimWork(db, 'outbox_delivery', 1000),
      claimWork(db, 'outbox_delivery', 1000),
    ]);
    const first = a ?? b;
    expect([a, b].filter(Boolean)).toHaveLength(1);
    const second = await claimWork(db, 'outbox_delivery', 31001);
    expect(second.lease_token).not.toBe(first.lease_token);
    await expect(
      deliverEvent(db, first.id, first.lease_token, 31002),
    ).rejects.toMatchObject({ code: 'STALE_LEASE' });
    expect(
      await heartbeatWork(
        db,
        'outbox_delivery',
        second.id,
        second.lease_token,
        31002,
      ),
    ).toBe(true);
    await deliverEvent(db, second.id, second.lease_token, 31003);
    expect(await db('engine_job').whereNull('capability')).toHaveLength(1);
    expect(
      await db('engine_attempt').where({ attempt: 1 }).first(),
    ).toMatchObject({ outcome: 'LEASE_EXPIRED' });
  });
  it('never lets an old SHA result replace the current PR projection', async () => {
    await ingest();
    const delivery = await claimWork(db, 'outbox_delivery');
    await deliverEvent(db, delivery.id, delivery.lease_token);
    const job = await claimWork(db, 'engine_job');
    await db.transaction(trx =>
      ingestPullRequest(
        trx,
        repoId,
        { ...pr, headSha: 'c'.repeat(40), updatedAt: '2026-11-30T10:01:00Z' },
        false,
      ),
    );
    expect(await completeContractJob(db, job.id, job.lease_token)).toBe(
      'SUPERSEDED',
    );
    expect(
      (await db('pull_request_snapshot').first()).current_job_id,
    ).toBeNull();
    await runEngine(db);
    const snapshot = await db('pull_request_snapshot').first();
    expect(
      await db('engine_job').whereNull('capability').where({ id: snapshot.current_job_id }).first(),
    ).toMatchObject({ head_sha: 'c'.repeat(40), state: 'SUCCEEDED' });
  });
  it('bounds retries, exposes DLQ and preserves authorized retry history', async () => {
    await ingest();
    let lease: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      lease = await claimWork(db, 'outbox_delivery', 1000 + attempt * 100000);
      await failWork(
        db,
        'outbox_delivery',
        lease.id,
        lease.lease_token,
        1001 + attempt * 100000,
      );
    }
    expect(await db('outbox_delivery').first()).toMatchObject({
      state: 'DLQ',
      attempts: 3,
    });
    await expect(retryDelivery(db, identity, lease.id)).rejects.toMatchObject({
      status: 403,
    });
    await retryDelivery(
      db,
      { ...identity, ownershipEntityRefs: ['group:default/chaski-operations'] },
      lease.id,
    );
    expect(await db('engine_retry')).toHaveLength(1);
    expect(await db('engine_attempt')).toHaveLength(3);
    await runEngine(db);
    expect(await db('outbox_delivery').first()).toMatchObject({
      state: 'DONE',
      attempts: 4,
    });
  });
});
