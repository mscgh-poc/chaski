import express from 'express';
import Router from 'express-promise-router';
import type { Knex } from 'knex';

export interface ChaskiCapabilities {
  service: 'chaski';
  mode: string;
  database: 'ready';
  status: 'ready';
}

export async function createRouter({
  database,
  mode,
}: {
  database: Knex;
  mode: string;
}): Promise<express.Router> {
  const router = Router();

  async function isDatabaseReady(): Promise<boolean> {
    try {
      await database.raw('select 1');
      return true;
    } catch {
      return false;
    }
  }

  router.get('/health', async (_req, res) => {
    const databaseReady = await isDatabaseReady();
    res.status(databaseReady ? 200 : 503).json({
      service: 'chaski',
      status: databaseReady ? 'ok' : 'unavailable',
      checks: { database: databaseReady ? 'ok' : 'unavailable' },
    });
  });

  router.get('/capabilities', async (_req, res) => {
    const databaseReady = await isDatabaseReady();
    if (!databaseReady) {
      res.status(503).json({
        service: 'chaski',
        status: 'unavailable',
        checks: { database: 'unavailable' },
      });
      return;
    }

    const capabilities: ChaskiCapabilities = {
      service: 'chaski',
      mode,
      database: 'ready',
      status: 'ready',
    };
    res.json(capabilities);
  });

  return router;
}
