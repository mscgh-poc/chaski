import knex, { Knex } from 'knex';
import express from 'express';
import request from 'supertest';
import { createRouter } from './router';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { reserveBootstrap } from './bootstrap';
import {
  deliverEvent,
  claimWork,
  ingestPullRequest,
  ObservedPullRequest,
  runEngine,
} from './engine';
import { createHash } from 'node:crypto';
import {
  authenticateRunner,
  claimRunnerJob,
  completeRunnerJob,
  heartbeatRunnerJob,
  stageRunnerArtifacts,
} from './runner';
import {
  exportRunnerEvidence,
  holdRunnerEvidence,
  purgeRunnerEvidence,
  retentionPlan,
} from './evidenceExport';

describe('runner protocol with real SQL (H06.1)', () => {
  let db: Knex;
  let root: string;
  let repoId: string;
  const settings = {
    enabled: true,
    token: 'r'.repeat(40),
    capabilities: ['build'],
  };
  const identity = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  const pr = (headSha: string, extra: Partial<ObservedPullRequest> = {}) => ({
    number: 7,
    headSha,
    baseSha: 'b'.repeat(40),
    mergeSha: null,
    state: 'open' as const,
    updatedAt: '2026-11-30T10:00:00Z',
    headRepoId: '4242',
    ...extra,
  });
  const ingestAndDeliver = async (value: ObservedPullRequest) => {
    await db.transaction(trx => ingestPullRequest(trx, repoId, value, false));
    for (;;) {
      const lease = await claimWork(db, 'outbox_delivery');
      if (!lease) break;
      await deliverEvent(db, lease.id, lease.lease_token);
    }
  };
  const pipelineJobs = () =>
    db('engine_job').whereNotNull('capability').orderBy('created_at');

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'chaski-runner-'));
    db = knex({
      client: 'better-sqlite3',
      connection: { filename: path.join(root, 'runner.db') },
      useNullAsDefault: true,
    });
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    repoId = (
      await reserveBootstrap(
        db,
        { enabled: false, owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
        identity,
        'runner-test-01',
        {
          name: 'chaski-demo-runner',
          groupOwner: identity.ownershipEntityRefs[0],
        },
      )
    ).operation.id;
    await db('bootstrap_operation')
      .where({ id: repoId })
      .update({
        status: 'COMPLETED',
        repo_id: '4242',
        commit_sha: 'c'.repeat(40),
      });
  });
  afterEach(async () => {
    await db.destroy();
    await rm(root, { recursive: true, force: true });
  });

  it('authenticates runners with their own token only', () => {
    expect(() =>
      authenticateRunner({ enabled: false }, 'Bearer x', 'r1'),
    ).toThrow(expect.objectContaining({ status: 503 }));
    expect(() =>
      authenticateRunner(settings, `Bearer ${'x'.repeat(40)}`, 'runner-1'),
    ).toThrow(expect.objectContaining({ status: 401 }));
    expect(() => authenticateRunner(settings, undefined, 'runner-1')).toThrow(
      expect.objectContaining({ status: 401 }),
    );
    expect(() =>
      authenticateRunner(settings, `Bearer ${settings.token}`, '../etc'),
    ).toThrow(expect.objectContaining({ status: 400 }));
    expect(
      authenticateRunner(settings, `Bearer ${settings.token}`, 'runner-1'),
    ).toBe('runner-1');
  });

  it('queues one pipeline job per SHA that only the external runner can claim', async () => {
    await ingestAndDeliver(pr('a'.repeat(40)));
    await runEngine(db);
    const [job] = await pipelineJobs();
    expect(job).toMatchObject({
      type: 'pipeline.pr',
      state: 'QUEUED',
      capability: 'build',
    });
    expect(
      await claimRunnerJob(db, settings, 'runner-1', {
        capabilities: ['scan'],
      }),
    ).toBeUndefined();
    const claimed = await claimRunnerJob(db, settings, 'runner-1', {
      capabilities: ['build'],
    });
    expect(claimed).toMatchObject({
      sha: 'a'.repeat(40),
      repository: {
        cloneUrl: 'https://github.com/mscgh-poc/chaski-demo-runner.git',
      },
      limits: { cpus: 1 },
    });
    expect(await db('chaski_runner').first()).toMatchObject({ id: 'runner-1' });
    expect(
      await completeRunnerJob(db, claimed!.id, claimed!.leaseToken, {
        outcome: 'SUCCEEDED',
        result: { isolation: 'VERIFIED' },
      }),
    ).toEqual({ state: 'SUCCEEDED' });
    await expect(
      completeRunnerJob(db, claimed!.id, claimed!.leaseToken, {
        outcome: 'SUCCEEDED',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it.each([false, true])('publishes pending only without an existing gate (existing: %s)', async existing => {
    const sha = 'a'.repeat(40);
    await ingestAndDeliver(pr(sha));
    const github = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_input, options) =>
      Response.json(options?.method === 'GET'
        ? { statuses: existing ? [{ context: 'chaski/quality-gate', state: 'success' }] : [] }
        : {}),
    );
    try {
      const job = await claimRunnerJob(
        db, settings, 'runner-1', { capabilities: ['build'] }, Date.now(),
        { enabled: true, token: 'fixture', owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' },
      );
      expect(job?.sha).toBe(sha);
      const posts = github.mock.calls.filter(([, options]) => options?.method === 'POST');
      expect(posts).toHaveLength(existing ? 0 : 1);
      if (!existing) {
        expect(String(posts[0][0])).toContain(`/statuses/${sha}`);
        expect(JSON.parse(String(posts[0][1]?.body))).toMatchObject({
          context: 'chaski/quality-gate',
          state: 'pending',
        });
      }
    } finally {
      github.mockRestore();
    }
  });

  it('seals, exports, holds and explicitly purges REAL_LOCAL evidence', async () => {
    await ingestAndDeliver(pr('a'.repeat(40)));
    await runEngine(db);
    const claimed = await claimRunnerJob(db, settings, 'runner-1', {
      capabilities: ['build'],
    });
    const sha = 'a'.repeat(40);
    const result = {
      checkout: { sha },
      classification: 'PASSED',
      steps: ['lint', 'build', 'test'].map(name => ({
        name,
        exitCode: 0,
        timedOut: false,
        durationMs: 10,
      })),
      tests: { total: 2, skipped: 0 },
      coverage: { lines: 100 },
      image: { id: `sha256:${'b'.repeat(64)}` },
      scans: {
        source: {
          status: 'OK',
          tools: [
            { tool: 'semgrep', status: 'OK' },
            { tool: 'trivy', target: 'fs', status: 'OK' },
            { tool: 'gitleaks', status: 'OK' },
          ],
          findings: [],
          findingsTruncated: false,
          artifacts: {},
        },
        image: {
          status: 'OK',
          tools: [{ tool: 'trivy', target: 'image', status: 'OK' }],
          findings: [],
          findingsTruncated: false,
          artifacts: { 'trivy-image.cdx.json': { digest: 'c'.repeat(64) } },
        },
      },
    };
    const completed = await completeRunnerJob(
      db,
      claimed!.id,
      claimed!.leaseToken,
      {
        outcome: 'SUCCEEDED',
        result,
      },
      Date.now(),
      root,
    );
    expect(completed).toMatchObject({ state: 'SUCCEEDED', evidence: 'SEALED' });
    const archive = await exportRunnerEvidence(db, root, identity, claimed!.id);
    expect(archive.zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(archive.manifest.origin).toBe('REAL_LOCAL');
    expect(await db('runner_evidence').where({ job_id: claimed!.id }).first()).toMatchObject({
      decision: 'ERROR',
    });
    const app = express().use(
      await createRouter({
        database: db,
        mode: 'local',
        evidenceRoot: root,
        identify: async () => identity,
      }),
    );
    const listing = await request(app).get('/evidence/runs').expect(200);
    expect(listing.body.items).toEqual([
      expect.objectContaining({ job_id: claimed!.id }),
    ]);
    const receipt = await request(app)
      .get(`/evidence/runs/${claimed!.id}/receipt`)
      .expect(200);
    expect(receipt.body).toMatchObject({
      manifestHash: archive.manifestHash,
      zipHash: archive.zipHash,
      origin: 'REAL_LOCAL',
    });
    const denied = express().use(
      await createRouter({
        database: db,
        mode: 'local',
        evidenceRoot: root,
        identify: async () => ({
          userEntityRef: 'user:default/outsider',
          ownershipEntityRefs: [],
        }),
      }),
    );
    const hidden = await request(denied).get(
      `/evidence/runs/${claimed!.id}/receipt`,
    );
    expect(hidden.status).toBe(404);

    await db('runner_evidence')
      .where({ job_id: claimed!.id })
      .update({ created_at: Date.now() - 40 * 86400000 });
    expect(
      (
        await retentionPlan(
          db,
          {
            userEntityRef: 'user:default/operator',
            ownershipEntityRefs: ['group:default/chaski-operations'],
          },
          30,
        )
      ).candidates,
    ).toEqual([
      expect.objectContaining({ id: claimed!.id, origin: 'REAL_LOCAL' }),
    ]);
    const operator = {
      userEntityRef: 'user:default/operator',
      ownershipEntityRefs: ['group:default/chaski-operations'],
    };
    await holdRunnerEvidence(db, operator, claimed!.id, 'release:real');
    await holdRunnerEvidence(db, operator, claimed!.id, 'release:real');
    expect((await retentionPlan(db, operator, 30)).candidates).toEqual([]);
    await expect(
      purgeRunnerEvidence(db, root, operator, claimed!.id, 30),
    ).rejects.toMatchObject({ code: 'RETENTION_PROTECTED' });
    await db('runner_evidence_hold').where({ job_id: claimed!.id }).delete();
    await purgeRunnerEvidence(db, root, operator, claimed!.id, 30);
    await expect(
      exportRunnerEvidence(db, root, identity, claimed!.id),
    ).rejects.toMatchObject({ status: 410 });
  });

  it('never runs code from a fork or unknown head repository', async () => {
    await ingestAndDeliver(pr('d'.repeat(40), { headRepoId: '999' }));
    expect(await pipelineJobs()).toEqual([
      expect.objectContaining({ state: 'REJECTED' }),
    ]);
    expect(
      await claimRunnerJob(db, settings, 'runner-1', {
        capabilities: ['build'],
      }),
    ).toBeUndefined();
  });

  it('cancels running and supersedes queued jobs when the head changes (T06)', async () => {
    await ingestAndDeliver(pr('a'.repeat(40)));
    const running = await claimRunnerJob(db, settings, 'runner-1', {
      capabilities: ['build'],
    });
    expect(
      await heartbeatRunnerJob(db, running!.id, running!.leaseToken),
    ).toMatchObject({ cancel: false });
    await ingestAndDeliver(
      pr('e'.repeat(40), { updatedAt: '2026-11-30T10:05:00Z' }),
    );
    expect(
      await heartbeatRunnerJob(db, running!.id, running!.leaseToken),
    ).toMatchObject({ cancel: true });
    // Even a "success" for the old head is kept only as history.
    expect(
      await completeRunnerJob(db, running!.id, running!.leaseToken, {
        outcome: 'SUCCEEDED',
      }),
    ).toEqual({ state: 'SUPERSEDED' });
    await ingestAndDeliver(
      pr('f'.repeat(40), { updatedAt: '2026-11-30T10:06:00Z' }),
    );
    const states = (await pipelineJobs()).map(j => [j.head_sha[0], j.state]);
    expect(states).toEqual([
      ['a', 'SUPERSEDED'],
      ['e', 'SUPERSEDED'],
      ['f', 'QUEUED'],
    ]);
  });

  it('fences late results after a lease expires and is reclaimed', async () => {
    await ingestAndDeliver(pr('a'.repeat(40)));
    const first = await claimRunnerJob(
      db,
      settings,
      'runner-1',
      {
        capabilities: ['build'],
      },
      1000,
    );
    const second = await claimRunnerJob(
      db,
      settings,
      'runner-2',
      {
        capabilities: ['build'],
      },
      1000 + 31000,
    );
    expect(second!.id).toBe(first!.id);
    expect(second!.attempt).toBe(2);
    await expect(
      heartbeatRunnerJob(db, first!.id, first!.leaseToken, 32000),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      completeRunnerJob(
        db,
        first!.id,
        first!.leaseToken,
        { outcome: 'SUCCEEDED' },
        32000,
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      await completeRunnerJob(
        db,
        second!.id,
        second!.leaseToken,
        { outcome: 'FAILED' },
        32000,
      ),
    ).toEqual({ state: 'FAILED' });
  });

  it('validates outcomes and result size', async () => {
    await ingestAndDeliver(pr('a'.repeat(40)));
    const job = await claimRunnerJob(db, settings, 'runner-1', {
      capabilities: ['build'],
    });
    await expect(
      completeRunnerJob(db, job!.id, job!.leaseToken, { outcome: 'PASS' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      completeRunnerJob(db, job!.id, job!.leaseToken, {
        outcome: 'ERROR',
        result: { log: 'x'.repeat(70 * 1024) },
      }),
    ).rejects.toMatchObject({ status: 413 });
  });

  it('stages verified native artifacts and seals them into the REAL_LOCAL bundle', async () => {
    await ingestAndDeliver(pr('a'.repeat(40)));
    const job = await claimRunnerJob(db, settings, 'runner-1', {
      capabilities: ['build'],
    });
    const junit = Buffer.from('<testsuites tests="6" failures="0"/>');
    const sha = createHash('sha256').update(junit).digest('hex');
    await expect(
      stageRunnerArtifacts(db, root, job!.id, job!.leaseToken, {
        files: [{ name: '../.env', sha256: sha, contentBase64: junit.toString('base64') }],
      }),
    ).rejects.toMatchObject({ status: 400, code: 'INVALID_ARTIFACT' });
    await expect(
      stageRunnerArtifacts(db, root, job!.id, job!.leaseToken, {
        files: [{ name: 'junit.xml', sha256: '0'.repeat(64), contentBase64: junit.toString('base64') }],
      }),
    ).rejects.toMatchObject({ status: 400, code: 'ARTIFACT_HASH_MISMATCH' });
    const staged = await stageRunnerArtifacts(db, root, job!.id, job!.leaseToken, {
      files: [{ name: 'junit.xml', sha256: sha, contentBase64: junit.toString('base64') }],
    });
    expect(staged.staged).toHaveLength(1);
    await completeRunnerJob(
      db,
      job!.id,
      job!.leaseToken,
      { outcome: 'SUCCEEDED', result: { checkout: { sha: 'a'.repeat(40) } } },
      Date.now(),
      root,
    );
    const exported = await exportRunnerEvidence(db, root, identity, job!.id);
    expect(exported.zip.includes(Buffer.from('junit.xml'))).toBe(true);
  });
});
