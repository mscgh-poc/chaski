import knex, { Knex } from 'knex';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { reserveBootstrap } from './bootstrap';
import { GithubClient, publishBootstrap } from './publish';

describe('bootstrap publication recovery (FIXTURE_TEST GitHub)', () => {
  let root: string;
  let database: Knex;
  let operationId: string;
  const taskId = '11111111-1111-1111-1111-111111111111';
  const identity = {
    userEntityRef: 'user:default/developer',
    ownershipEntityRefs: ['group:default/chaski-development'],
  };
  const settings = {
    enabled: true,
    owner: 'mscgh-poc',
    repoPrefix: 'chaski-demo-',
    token: 'fixture-secret',
  };
  const name = 'chaski-demo-recovery';
  let repo: any;
  let marker: string | undefined;
  let call: jest.Mock;
  let register: jest.Mock;
  const run = () =>
    publishBootstrap({
      root,
      database,
      operationId,
      identity,
      settings,
      taskId,
      register,
      github: { call } as unknown as GithubClient,
    });
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'chaski-publish-'));
    database = knex({
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    });
    await database.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    operationId = (
      await reserveBootstrap(database, settings, identity, 'recovery-001', {
        name,
        groupOwner: identity.ownershipEntityRefs[0],
      })
    ).operation.id;
    const source = path.join(root, 'runtime/generated', taskId);
    await mkdir(source, { recursive: true });
    await mkdir(path.join(root, 'templates/microservice/skeleton'), {
      recursive: true,
    });
    await writeFile(
      path.join(root, 'templates/microservice/skeleton/package.json'),
      '{}',
    );
    await writeFile(
      path.join(source, 'package.json'),
      JSON.stringify({ name }),
    );
    await writeFile(
      path.join(source, 'chaski-generation.json'),
      JSON.stringify({
        createdBy: identity.userEntityRef,
        owner: identity.ownershipEntityRefs[0],
      }),
    );
    repo = undefined;
    marker = undefined;
    register = jest.fn().mockResolvedValue(undefined);
    call = jest.fn(async (method, route, body) => {
      if (route === `/repos/mscgh-poc/${name}`) return repo;
      if (route === '/orgs/mscgh-poc/repos') {
        repo = {
          id: 123,
          description: body.description,
          private: body.private,
          owner: { login: 'mscgh-poc' },
          html_url: `https://github.com/mscgh-poc/${name}`,
          default_branch: 'main',
        };
        return repo;
      }
      if (route.includes('/git/ref/'))
        return { object: { sha: marker ? 'published-sha' : 'seed-sha' } };
      if (route.includes('/contents/'))
        return marker
          ? { content: Buffer.from(marker).toString('base64') }
          : undefined;
      if (route.endsWith('/git/commits/seed-sha')) return { parents: [] };
      if (route.endsWith('/git/trees')) {
        marker = body.tree.find(
          (entry: any) => entry.path === '.chaski-bootstrap.json',
        ).content;
        return { sha: 'tree-sha' };
      }
      if (route.endsWith('/git/commits')) return { sha: 'published-sha' };
      if (method === 'PATCH') return {};
      throw new Error('Unexpected request');
    });
  });
  afterEach(async () => {
    await database.destroy();
    await rm(root, { recursive: true, force: true });
  });
  it('recovers failed catalog registration without publishing twice', async () => {
    register.mockRejectedValueOnce(new Error('catalog offline'));
    await expect(run()).rejects.toMatchObject({
      code: 'PUBLICATION_INTERRUPTED',
    });
    expect(await database('bootstrap_operation').first()).toMatchObject({
      status: 'PARTIAL',
      phase: 'CATALOG',
      commit_sha: 'published-sha',
    });
    expect(await run()).toMatchObject({ status: 'COMPLETED', published: true });
    expect(repo.private).toBe(false);
    expect(
      call.mock.calls.filter(
        ([method, route]) =>
          method === 'POST' && route === '/orgs/mscgh-poc/repos',
      ),
    ).toHaveLength(1);
    expect(
      call.mock.calls.filter(([method]) => method === 'PATCH'),
    ).toHaveLength(1);
    const before = call.mock.calls.length;
    await run();
    expect(call).toHaveBeenCalledTimes(before);
  });
  it('recovers a timeout after repository creation', async () => {
    const implementation = call.getMockImplementation()!;
    call.mockImplementation(async (...args) => {
      const result = await implementation(...args);
      if (args[1] === '/orgs/mscgh-poc/repos') {
        call.mockImplementation(implementation);
        throw new Error('timeout');
      }
      return result;
    });
    await expect(run()).rejects.toMatchObject({ status: 502 });
    expect(await run()).toMatchObject({ status: 'COMPLETED' });
    expect(
      call.mock.calls.filter(([, route]) => route === '/orgs/mscgh-poc/repos'),
    ).toHaveLength(1);
  });
  it('refuses pre-existing unrelated repositories without writing', async () => {
    repo = { id: 9, description: 'Someone else' };
    await expect(run()).rejects.toMatchObject({ status: 409 });
    expect(call.mock.calls.every(([method]) => method === 'GET')).toBe(true);
    expect(register).not.toHaveBeenCalled();
  });
  it('rejects source changes after a partial publication', async () => {
    register.mockRejectedValueOnce(new Error('offline'));
    await expect(run()).rejects.toMatchObject({ status: 502 });
    await writeFile(
      path.join(root, 'runtime/generated', taskId, 'package.json'),
      JSON.stringify({ name, changed: true }),
    );
    await expect(run()).rejects.toMatchObject({ code: 'SOURCE_CHANGED' });
  });
  it('replays a completed operation even if the trusted template changed since', async () => {
    expect(await run()).toMatchObject({ status: 'COMPLETED' });
    const writes = call.mock.calls.length;
    await writeFile(
      path.join(root, 'runtime/generated', taskId, 'package.json'),
      JSON.stringify({ name, template: 'microservice-v2' }),
    );
    expect(await run()).toMatchObject({ status: 'COMPLETED' });
    expect(call.mock.calls.length).toBe(writes);
  });
  it('preserves private visibility for historical reservations', async () => {
    await database('bootstrap_operation')
      .where({ id: operationId })
      .update({ visibility: 'private' });
    expect(await run()).toMatchObject({
      status: 'COMPLETED',
      visibility: 'private',
    });
    expect(repo.private).toBe(true);
    expect(
      call.mock.calls.some(
        ([method, route]) =>
          method === 'PATCH' && route === `/repos/mscgh-poc/${name}`,
      ),
    ).toBe(false);
  });
  it('rejects an unexpected remote visibility without changing it', async () => {
    repo = {
      id: 123,
      description: `Chaski bootstrap ${operationId}`,
      owner: { login: 'mscgh-poc' },
      private: true,
    };
    await expect(run()).rejects.toMatchObject({ code: 'REMOTE_SCOPE' });
    expect(call.mock.calls.every(([method]) => method === 'GET')).toBe(true);
  });
  it('rejects embedded credentials before any remote call', async () => {
    await writeFile(
      path.join(root, 'runtime/generated', taskId, 'package.json'),
      JSON.stringify({ name, description: settings.token }),
    );
    await expect(run()).rejects.toMatchObject({ code: 'SENSITIVE_SOURCE' });
    expect(call).not.toHaveBeenCalled();
  });
  it('publishes apiops archetype including generated catalog-info.yaml', async () => {
    const source = path.join(root, 'runtime/generated', taskId);
    await mkdir(path.join(root, 'templates/apiops/skeleton'), { recursive: true });
    await writeFile(path.join(root, 'templates/apiops/skeleton/package.json'), '{}');
    await writeFile(path.join(root, 'templates/apiops/skeleton/openapi.json'), '{}');
    await writeFile(path.join(source, 'openapi.json'), '{"openapi":"3.0.3"}');
    await writeFile(path.join(source, 'catalog-info.yaml'), 'kind: Component\n---\nkind: API\n');
    await writeFile(
      path.join(source, 'chaski-generation.json'),
      JSON.stringify({
        archetype: 'apiops',
        createdBy: identity.userEntityRef,
        owner: identity.ownershipEntityRefs[0],
      }),
    );
    expect(await run()).toMatchObject({ status: 'COMPLETED' });
    const treeCall = call.mock.calls.find(([, route]) => String(route).endsWith('/git/trees'));
    const paths = treeCall?.[2]?.tree?.map((e: any) => e.path) ?? [];
    expect(paths).toContain('openapi.json');
    expect(paths).toContain('catalog-info.yaml');
  });
});
