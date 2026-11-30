import express from 'express';
import request from 'supertest';
import type { Knex } from 'knex';
import { createRouter } from './router';

describe('Chaski health and capabilities routes', () => {
  it('protects GitHub preflight and reports disabled without credentials', async () => {
    const database = {} as Knex;
    const denied = express();
    denied.use(await createRouter({ database, mode: 'local' }));
    await request(denied).get('/github/preflight').expect(403);
    const allowed = express();
    allowed.use(
      await createRouter({
        database,
        mode: 'local',
        authorizeGithub: async () => true,
      }),
    );
    const result = await request(allowed).get('/github/preflight').expect(200);
    expect(result.body.status).toBe('DISABLED');
  });
  it('reports the real database check and local capabilities', async () => {
    const database = {
      raw: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
    } as unknown as Knex;
    const app = express();
    app.use(await createRouter({ database, mode: 'local' }));

    await request(app)
      .get('/health')
      .expect(200, {
        service: 'chaski',
        status: 'ok',
        checks: { database: 'ok' },
      });
    await request(app).get('/capabilities').expect(200, {
      service: 'chaski',
      mode: 'local',
      database: 'ready',
      status: 'ready',
    });
    expect(database.raw).toHaveBeenCalledWith('select 1');
  });

  it('returns a redacted 503 when the database check fails', async () => {
    const database = {
      raw: jest.fn().mockRejectedValue(new Error('password=must-not-leak')),
    } as unknown as Knex;
    const app = express();
    app.use(await createRouter({ database, mode: 'local' }));

    const health = await request(app).get('/health').expect(503);
    const capabilities = await request(app).get('/capabilities').expect(503);
    const response = JSON.stringify([health.body, capabilities.body]);

    expect(response).not.toContain('must-not-leak');
    expect(response).toContain('unavailable');
  });
});
