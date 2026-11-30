import express from 'express';
import Router from 'express-promise-router';
import type { Knex } from 'knex';
import { githubPreflight, GithubSettings } from './github';

export interface ChaskiCapabilities {
  service: 'chaski';
  mode: string;
  database: 'ready';
  status: 'ready';
}

export async function createRouter({
  database,
  mode,
  github = { enabled: false },
  authorizeGithub = async () => false,
}: {
  database: Knex;
  mode: string;
  github?: GithubSettings;
  authorizeGithub?: (request: express.Request) => Promise<boolean>;
}): Promise<express.Router> {
  const router = Router();
  router.get('/github/preflight', async (req, res) => {
    if (!(await authorizeGithub(req))) {
      res
        .status(403)
        .json({
          error: 'Solo el operador puede revisar la integración GitHub.',
        });
      return;
    }
    res.json(await githubPreflight(github));
  });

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
