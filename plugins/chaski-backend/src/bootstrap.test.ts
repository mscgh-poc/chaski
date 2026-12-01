import { createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import knex, { Knex } from 'knex';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRouter } from './router';
import { reserveBootstrap, readBootstrap } from './bootstrap';

const settings = {
  enabled: false,
  owner: 'mscgh-poc',
  repoPrefix: 'chaski-demo-',
};
const developer = {
  userEntityRef: 'user:default/developer',
  ownershipEntityRefs: ['group:default/chaski-development'],
};
const viewer = {
  userEntityRef: 'user:default/viewer',
  ownershipEntityRefs: ['group:default/chaski-viewers'],
};
const input = {
  name: 'chaski-demo-items',
  groupOwner: developer.ownershipEntityRefs[0],
};

describe('durable bootstrap reservations', () => {
  let database: Knex;
  let directory: string;
  const connect = () =>
    knex({
      client: 'better-sqlite3',
      connection: { filename: path.join(directory, 'bootstrap.db') },
      useNullAsDefault: true,
    });
  beforeEach(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'chaski-bootstrap-'));
    database = connect();
    await database.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
  });
  afterEach(async () => {
    await database.destroy();
    await rm(directory, { recursive: true, force: true });
  });

  it('persists across reconnects and returns the same operation on replay', async () => {
    const first = await reserveBootstrap(
      database,
      settings,
      developer,
      'request-0001',
      input,
    );
    await database.destroy();
    database = connect();
    const replay = await reserveBootstrap(
      database,
      settings,
      developer,
      'request-0001',
      input,
    );
    expect(replay.operation.id).toBe(first.operation.id);
    expect(replay.replayed).toBe(true);
    expect(replay.operation.published).toBe(false);
    expect(replay.operation.visibility).toBe('public');
    expect((await database('bootstrap_operation')).length).toBe(1);
  });
  it('records the current template version and replays historical v1 reservations', async () => {
    const first = await reserveBootstrap(database, settings, developer, 'request-v2-01', input);
    expect(first.operation.templateVersion).toBe('microservice-v2');
    // Simulate a reservation created before the v2 template existed.
    const v1 = { owner: 'mscgh-poc', name: input.name, groupOwner: input.groupOwner, templateVersion: 'microservice-v1' };
    await database('bootstrap_operation').where({ id: first.operation.id }).update({
      template_version: 'microservice-v1',
      request_hash: createHash('sha256').update(JSON.stringify(v1)).digest('hex'),
    });
    const replay = await reserveBootstrap(database, settings, developer, 'request-v2-01', input);
    expect(replay.operation).toMatchObject({ id: first.operation.id, templateVersion: 'microservice-v1' });
    expect(replay.replayed).toBe(true);
  });
  it('deduplicates concurrent requests and rejects changed input/name collisions', async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        reserveBootstrap(database, settings, developer, 'request-0001', input),
      ),
    );
    expect(new Set(results.map(result => result.operation.id)).size).toBe(1);
    await expect(
      reserveBootstrap(database, settings, developer, 'request-0001', {
        ...input,
        name: 'chaski-demo-other',
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      reserveBootstrap(database, settings, developer, 'request-0002', input),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('rejects viewers, foreign owners, invalid keys and out-of-scope repositories', async () => {
    await expect(
      reserveBootstrap(database, settings, viewer, 'request-0001', input),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      reserveBootstrap(database, settings, developer, 'request-0001', {
        ...input,
        groupOwner: 'group:default/chaski-operations',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      reserveBootstrap(database, settings, developer, undefined, input),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      reserveBootstrap(database, settings, developer, 'request-0001', {
        ...input,
        name: 'chaski-platform',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await database('bootstrap_operation')).toHaveLength(0);
  });
  it('enforces API authentication, ownership and HTTP replay semantics', async () => {
    const app = express();
    app.use(
      await createRouter({
        database,
        mode: 'local',
        github: settings,
        identify: async () => developer,
      }),
    );
    const first = await request(app)
      .post('/bootstrap/reservations')
      .set('Idempotency-Key', 'request-0001')
      .send(input)
      .expect(201);
    await request(app)
      .post('/bootstrap/reservations')
      .set('Idempotency-Key', 'request-0001')
      .send(input)
      .expect(200);
    await expect(
      readBootstrap(database, first.body.operation.id, viewer),
    ).rejects.toMatchObject({ status: 404 });
    const anonymous = express();
    anonymous.use(
      await createRouter({ database, mode: 'local', github: settings }),
    );
    await request(anonymous)
      .post('/bootstrap/reservations')
      .send(input)
      .expect(401);
  });
});
