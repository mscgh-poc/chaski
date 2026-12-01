import knex, { Knex } from 'knex';
import path from 'node:path';
import { reserveBootstrap } from './bootstrap';
import { pollRepository } from './poller';

describe('GitHub poller fixture responses', () => {
  let db: Knex;
  let row: any;
  let request: jest.Mock;
  const settings = {
    enabled: true,
    owner: 'mscgh-poc',
    repoPrefix: 'chaski-demo-',
    token: 'fixture-token',
  };
  const pull = (number = 1, changes = {}) => ({
    number,
    state: 'open',
    head: { sha: 'a'.repeat(40) },
    base: { sha: 'b'.repeat(40), repo: { id: 1 } },
    updated_at: '2026-11-30T10:00:00Z',
    merged_at: null,
    ...changes,
  });
  const response = (data: unknown, headers = {}) =>
    new Response(JSON.stringify(data), { status: 200, headers });
  beforeEach(async () => {
    db = knex({
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    });
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    const identity = {
      userEntityRef: 'user:default/developer',
      ownershipEntityRefs: ['group:default/chaski-development'],
    };
    const id = (
      await reserveBootstrap(db, settings, identity, 'poller-test-01', {
        name: 'chaski-demo-poller',
        groupOwner: identity.ownershipEntityRefs[0],
      })
    ).operation.id;
    await db('bootstrap_operation')
      .where({ id })
      .update({
        status: 'COMPLETED',
        repo_id: '1',
        commit_sha: 'a'.repeat(40),
      });
    row = await db('bootstrap_operation').where({ id }).first();
    request = jest.fn();
  });
  afterEach(async () => db.destroy());
  it('paginates baseline, skips historical merges and uses the ETag on replay', async () => {
    request
      .mockResolvedValueOnce(
        response(
          Array.from({ length: 100 }, (_, i) =>
            pull(i + 1, {
              state: 'closed',
              merged_at: '2026-11-30T10:00:00Z',
              merge_commit_sha: 'c'.repeat(40),
            }),
          ),
          { etag: 'fixture-etag' },
        ),
      )
      .mockResolvedValueOnce(response([pull(101)]));
    await pollRepository(db, row, settings, request, 1000);
    expect(request).toHaveBeenCalledTimes(2);
    expect(await db('domain_event')).toHaveLength(1);
    request.mockResolvedValueOnce(new Response(null, { status: 304 }));
    await pollRepository(db, row, settings, request, 47000);
    expect(request.mock.calls[2][1].headers['if-none-match']).toBe(
      'fixture-etag',
    );
    expect(await db('domain_event')).toHaveLength(1);
  });
  it('reconciles SHA and merge after subsequent polls without duplicate effects', async () => {
    request.mockResolvedValueOnce(response([pull()]));
    await pollRepository(db, row, settings, request, 1000);
    request.mockResolvedValueOnce(
      response([
        pull(1, {
          head: { sha: 'c'.repeat(40) },
          updated_at: '2026-11-30T11:00:00Z',
        }),
      ]),
    );
    await pollRepository(db, row, settings, request, 47000);
    request.mockResolvedValueOnce(
      response([
        pull(1, {
          head: { sha: 'c'.repeat(40) },
          state: 'closed',
          merged_at: '2026-11-30T12:00:00Z',
          merge_commit_sha: 'd'.repeat(40),
          updated_at: '2026-11-30T12:00:00Z',
        }),
      ]),
    );
    await pollRepository(db, row, settings, request, 94000);
    expect((await db('domain_event')).map(e => e.type)).toEqual([
      'pr.opened',
      'pr.synchronized',
      'pr.merged',
    ]);
  });
  it.each([
    [403, 'FORBIDDEN'],
    [429, 'RATE_LIMIT'],
    [500, 'HTTP_500'],
  ])('records HTTP %s separately from no events', async (status, code) => {
    request.mockResolvedValueOnce(
      new Response('sensitive response', { status: status as number }),
    );
    await pollRepository(db, row, settings, request, 1000);
    const cursor = await db('github_cursor').first();
    expect(cursor.status).toBe(code);
    expect(cursor.last_success_at).toBeNull();
    expect(cursor.last_error).not.toContain('sensitive');
    await pollRepository(db, row, settings, request, 1001);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('records network failures without leaking error details', async () => {
    request.mockRejectedValueOnce(new Error('token=secret'));
    await pollRepository(db, row, settings, request, 1000);
    expect(await db('github_cursor').first()).toMatchObject({
      status: 'NETWORK_ERROR',
      last_error: 'NETWORK_ERROR',
    });
  });
});
