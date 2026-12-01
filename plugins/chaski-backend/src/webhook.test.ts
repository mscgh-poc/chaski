import { createHmac } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import knex, { Knex } from 'knex';
import path from 'node:path';
import { createRouter } from './router';
import { reserveBootstrap } from './bootstrap';

describe('local raw-body webhook HMAC', () => {
  let db: Knex;
  let app: express.Express;
  const settings = {
    enabled: true,
    owner: 'mscgh-poc',
    repoPrefix: 'chaski-demo-',
    webhookSecret: 'fixture-secret-only-for-unit-tests-12345',
  };
  const body = JSON.stringify({
    repository: {
      id: 99,
      name: 'chaski-demo-webhook',
      owner: { login: 'mscgh-poc' },
    },
    action: 'synchronize',
  });
  const signature = (text: string) =>
    `sha256=${createHmac('sha256', settings.webhookSecret)
      .update(text)
      .digest('hex')}`;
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
      await reserveBootstrap(db, settings, identity, 'webhook-test-01', {
        name: 'chaski-demo-webhook',
        groupOwner: identity.ownershipEntityRefs[0],
      })
    ).operation.id;
    await db('bootstrap_operation')
      .where({ id })
      .update({ status: 'COMPLETED', repo_id: '99' });
    app = express();
    app.use(
      await createRouter({ database: db, mode: 'local', github: settings }),
    );
  });
  afterEach(async () => db.destroy());
  const post = (value = body) =>
    request(app)
      .post('/github/webhook')
      .set('content-type', 'application/json')
      .set('X-GitHub-Delivery', 'fixture-delivery-001')
      .set('X-GitHub-Event', 'pull_request')
      .set('X-Hub-Signature-256', signature(value))
      .send(value);
  it('deduplicates signed delivery and stores only digest/identity', async () => {
    await post().expect(202);
    await post().expect(200);
    expect(await db('github_webhook_receipt')).toHaveLength(1);
    expect(await db('domain_event')).toHaveLength(0);
    expect(JSON.stringify(await db('github_webhook_receipt'))).not.toContain(
      'synchronize',
    );
  });
  it('rejects unsigned or modified bytes and same id with different content', async () => {
    await request(app)
      .post('/github/webhook')
      .set('content-type', 'application/json')
      .send(body)
      .expect(401);
    await request(app)
      .post('/github/webhook')
      .set('content-type', 'application/json')
      .set('X-Hub-Signature-256', signature(body))
      .send(`${body} `)
      .expect(401);
    await post().expect(202);
    await post(`${body} `).expect(409);
  });
});
