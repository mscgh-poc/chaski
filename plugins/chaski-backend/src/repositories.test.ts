import knex, { Knex } from 'knex';
import path from 'node:path';
import { listRepositories, repositoryProtection } from './repositories';
import { reserveBootstrap } from './bootstrap';
import { GithubClient } from './publish';

describe('repository visibility and live protection (GitHub fixtures)', () => {
  let database: Knex;
  let id: string;
  const identity = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  const settings = {
    enabled: true,
    token: 'fixture-token',
    owner: 'mscgh-poc',
    repoPrefix: 'chaski-demo-',
  };
  beforeEach(async () => {
    database = knex({
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    });
    await database.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    id = (
      await reserveBootstrap(database, settings, identity, 'repository-01', {
        name: 'chaski-demo-repository',
        groupOwner: identity.ownershipEntityRefs[0],
      })
    ).operation.id;
    await database('bootstrap_operation')
      .where({ id })
      .update({ status: 'COMPLETED', repo_id: '1', commit_sha: 'abc' });
  });
  afterEach(async () => database.destroy());
  it('does not expose another group repositories or query GitHub on denied access', async () => {
    const other = {
      userEntityRef: 'user:default/viewer',
      ownershipEntityRefs: [],
    };
    expect((await listRepositories(database, other)).items).toHaveLength(0);
    await expect(
      repositoryProtection(database, other, id, settings),
    ).rejects.toMatchObject({ status: 404 });
    expect((await listRepositories(database, identity)).items).toHaveLength(1);
  });
  it('verifies review protection without claiming a quality gate', async () => {
    const call = jest
      .fn()
      .mockResolvedValueOnce({ id: 1, default_branch: 'main' })
      .mockResolvedValueOnce({
        required_pull_request_reviews: {
          required_approving_review_count: 1,
          dismiss_stale_reviews: true,
        },
        enforce_admins: { enabled: true },
        allow_force_pushes: { enabled: false },
        allow_deletions: { enabled: false },
      });
    expect(
      await repositoryProtection(database, identity, id, settings, {
        call,
      } as unknown as GithubClient),
    ).toMatchObject({ status: 'VERIFIED', qualityGate: 'NOT_REQUIRED' });
  });
  it('reports absent protection pending and network failure unavailable', async () => {
    const call = jest
      .fn()
      .mockResolvedValueOnce({ id: 1, default_branch: 'main' })
      .mockResolvedValueOnce(undefined);
    expect(
      await repositoryProtection(database, identity, id, settings, {
        call,
      } as unknown as GithubClient),
    ).toMatchObject({ status: 'PENDING' });
    call.mockRejectedValueOnce(new Error('secret upstream detail'));
    const result = await repositoryProtection(
      database,
      identity,
      id,
      settings,
      { call } as unknown as GithubClient,
    );
    expect(result.status).toBe('UNAVAILABLE');
    expect(JSON.stringify(result)).not.toContain('secret upstream');
  });
});
