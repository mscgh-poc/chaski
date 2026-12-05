import knex, { type Knex } from 'knex';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { reserveBootstrap } from './bootstrap';
import { claimDevDeployment, updateDevDeployment } from './devDeployment';
import { exportRunnerEvidence } from './evidenceExport';
import { GithubClient } from './publish';

jest.mock('./evidenceExport', () => ({
  ...jest.requireActual('./evidenceExport'),
  exportRunnerEvidence: jest.fn(),
}));

describe('dev deployment from a verified main merge', () => {
  const operator = {
    userEntityRef: 'user:default/operator',
    ownershipEntityRefs: ['group:default/chaski-operations'],
  };
  const github = { enabled: true, token: 'fixture', owner: 'mscgh-poc', repoPrefix: 'chaski-demo-' };
  const sha = 'a'.repeat(40);
  const digest = `sha256:${'b'.repeat(64)}`;
  let db: Knex;
  let id: string;
  let client: GithubClient;

  beforeEach(async () => {
    db = knex({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
    await db.migrate.latest({ directory: path.join(__dirname, '../migrations') });
    const { operation } = await reserveBootstrap(db, github, operator, 'deploy-test-0001', {
      name: 'chaski-demo-items-v2', groupOwner: operator.ownershipEntityRefs[0],
    });
    const repository = operation.id;
    await db('bootstrap_operation').where({ id: repository })
      .update({ status: 'COMPLETED', repo_id: '4242', commit_sha: 'c'.repeat(40), visibility: 'public' });
    id = randomUUID();
    const event = randomUUID();
    await db('domain_event').insert({
      id: event, dedup_key: 'dev-fixture', repository_id: repository, type: 'pr.merged',
      schema_version: 1, aggregate_id: 'fixture', occurred_at: new Date().toISOString(),
      received_at: Date.now(), source: 'fixture', origin: 'REAL_GITHUB',
      actor_ref: 'service:chaski/fixture', correlation_id: event, payload: JSON.stringify({ subjectSha: sha }),
    });
    await db('engine_job').insert({
      id, repository_id: repository, event_id: event, logical_key: 'dev-fixture',
      type: 'pipeline.merge', state: 'SUCCEEDED', head_sha: sha, pull_request: 1,
      correlation_id: event, created_at: Date.now(), finished_at: Date.now(),
      result: JSON.stringify({ checkout: { sha }, image: { id: digest } }),
    });
    await db('runner_evidence').insert({
      job_id: id, repository_id: repository, actor_ref: operator.userEntityRef,
      sha, origin: 'REAL_LOCAL', outcome: 'SUCCEEDED', decision: 'PASS', bundle_id: randomUUID(),
      manifest_hash: 'd'.repeat(64), zip_hash: 'e'.repeat(64), created_at: Date.now(),
    });
    client = new GithubClient('fixture', async url => Response.json(
      String(url).endsWith('/git/ref/heads/main') ? { object: { sha } }
        : String(url).endsWith('/pulls/1') ? {
          merged: true, merge_commit_sha: sha, base: { ref: 'main', repo: { id: 4242 } },
        } : { id: 4242, default_branch: 'main' },
    ));
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await db.destroy();
  });

  const claim = () => claimDevDeployment(db, operator, github, 'fixture', client);

  it('fences the verified deployment and saves its observed Git commit', async () => {
    const lease = await claim();
    expect(lease).toMatchObject({ status: 'REQUESTED', jobId: id, sha, digest });
    expect(exportRunnerEvidence).toHaveBeenCalledWith(db, 'fixture', operator, id);
    expect(await claim()).toEqual({ status: 'BUSY' });
    const leaseToken = 'leaseToken' in lease ? lease.leaseToken : undefined;
    await expect(updateDevDeployment(db, operator, id, {
      leaseToken, state: 'HEALTHY', commit: sha,
    })).rejects.toMatchObject({ status: 409 });
    for (const state of ['RECONCILING', 'VERIFYING', 'HEALTHY'])
      await expect(updateDevDeployment(db, operator, id, { leaseToken, state, commit: sha }))
        .resolves.toEqual({ state });
    expect(await db('dev_deployment').where({ job_id: id }).first())
      .toMatchObject({ state: 'HEALTHY', observed_commit: sha, lease_token: null });
    expect(await claim()).toEqual({ status: 'HEALTHY' });
  });

  it.each(['FAIL', 'ERROR'])('does not deploy evidence with decision %s', async decision => {
    await db('runner_evidence').where({ job_id: id }).update({ decision });
    expect(await claim()).toEqual({ status: 'NO_RELEASE' });
    expect(await db('dev_deployment')).toEqual([]);
    expect(exportRunnerEvidence).not.toHaveBeenCalled();
  });

  it('will not deploy a successful job for a previous main SHA', async () => {
    await db('engine_job').where({ id }).update({ head_sha: 'f'.repeat(40) });
    expect(await claim()).toEqual({ status: 'NO_RELEASE' });
  });

  it('will not deploy a simulated merge event', async () => {
    await db('domain_event').update({ origin: 'SIMULATED' });
    expect(await claim()).toEqual({ status: 'NO_RELEASE' });
  });
});
