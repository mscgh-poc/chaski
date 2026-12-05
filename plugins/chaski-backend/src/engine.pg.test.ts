import knex, { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { reserveBootstrap } from './bootstrap';
import {
  claimWork,
  completeContractJob,
  deliverEvent,
  engineOverview,
  ingestPullRequest,
} from './engine';

/**
 * Concurrency against a real local PostgreSQL (FOR UPDATE SKIP LOCKED is not
 * exercised by SQLite). Runs only when CHASKI_TEST_PG_URL points to an admin
 * connection, e.g. postgres://user:pass@127.0.0.1:5433/postgres. It creates and
 * drops its own temporary database; nothing else is touched.
 */
const adminUrl = process.env.CHASKI_TEST_PG_URL;
const maybe = adminUrl ? describe : describe.skip;

maybe('durable engine concurrency on real PostgreSQL', () => {
  const database = `chaski_engine_test_${process.pid}`;
  let admin: Knex;
  let db: Knex;
  let repoId: string;
  const identity = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  const sha = (n: number, c = 'a') =>
    n.toString(16).padStart(8, '0') + c.repeat(32);

  beforeAll(async () => {
    admin = knex({ client: 'pg', connection: adminUrl, pool: { min: 0, max: 1 } });
    await admin.raw(`DROP DATABASE IF EXISTS ??`, [database]);
    await admin.raw(`CREATE DATABASE ??`, [database]);
    const url = new URL(adminUrl!);
    url.pathname = `/${database}`;
    db = knex({ client: 'pg', connection: url.toString(), pool: { max: 10 } });
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    repoId = (
      await reserveBootstrap(
        db,
        { enabled: false, owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
        identity,
        'engine-pg-test-01',
        {
          name: 'chaski-demo-engine-pg',
          groupOwner: identity.ownershipEntityRefs[0],
        },
      )
    ).operation.id;
  }, 60000);

  afterAll(async () => {
    await db?.destroy();
    await admin?.raw(`DROP DATABASE IF EXISTS ?? WITH (FORCE)`, [database]);
    await admin?.destroy();
  });

  it('deduplicates the same PR observed by concurrent transactions (T05)', async () => {
    const pr = {
      number: 1,
      headSha: sha(1),
      baseSha: 'b'.repeat(40),
      mergeSha: null,
      state: 'open' as const,
      updatedAt: '2026-11-30T10:00:00Z',
    };
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        db.transaction(trx => ingestPullRequest(trx, repoId, pr, false)),
      ),
    );
    // Concurrent upserts may abort with a serialization/unique error; none may duplicate.
    expect(results.some(r => r.status === 'fulfilled')).toBe(true);
    expect(await db('domain_event').where({ repository_id: repoId })).toHaveLength(1);
    expect(await db('outbox_delivery')).toHaveLength(1);
  });

  it('lists visible dev deployments using the repository ID type in PostgreSQL', async () => {
    await db('bootstrap_operation').where({ id: repoId })
      .update({ status: 'COMPLETED', commit_sha: sha(1) });
    const jobId = randomUUID();
    await db('dev_deployment').insert({
      job_id: jobId,
      repository_id: repoId,
      sha: sha(1),
      digest: `sha256:${'a'.repeat(64)}`,
      state: 'HEALTHY',
      observed_commit: sha(2),
      updated_at: Date.now(),
    });
    const result = await engineOverview(db, identity);
    expect(result.deployments).toEqual([
      expect.objectContaining({ job_id: jobId, state: 'HEALTHY' }),
    ]);
  });

  it('never hands the same lease to two concurrent workers', async () => {
    const repository = repoId;
    for (let n = 2; n <= 25; n++) {
      const number = n;
      await db.transaction(trx =>
        ingestPullRequest(
          trx,
          repository,
          {
            number,
            headSha: sha(number),
            baseSha: 'b'.repeat(40),
            mergeSha: null,
            state: 'open',
            updatedAt: '2026-11-30T10:00:00Z',
          },
          false,
        ),
      );
    }
    const total = Number(
      (await db('outbox_delivery').count({ c: '*' }))[0].c,
    );
    const claimed: string[] = [];
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (;;) {
          const lease = await claimWork(db, 'outbox_delivery');
          if (!lease) return;
          claimed.push(lease.id);
          await deliverEvent(db, lease.id, lease.lease_token);
        }
      }),
    );
    expect(claimed).toHaveLength(total);
    expect(new Set(claimed).size).toBe(total);
    expect(
      await db('outbox_delivery').whereNot({ state: 'DONE' }),
    ).toHaveLength(0);
    const attempts = await db('engine_attempt')
      .where({ object_type: 'outbox_delivery' })
      .groupBy('object_id')
      .select('object_id')
      .count({ c: '*' });
    expect(attempts.every(a => Number(a.c) === 1)).toBe(true);

    const jobs: string[] = [];
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (;;) {
          const lease = await claimWork(db, 'engine_job');
          if (!lease) return;
          jobs.push(lease.id);
          await completeContractJob(db, lease.id, lease.lease_token);
        }
      }),
    );
    expect(new Set(jobs).size).toBe(jobs.length);
    expect(jobs).toHaveLength(total);
    expect(
      await db('engine_job').whereNull('capability').whereNot({ state: 'SUCCEEDED' }),
    ).toHaveLength(0);
  }, 60000);
});
