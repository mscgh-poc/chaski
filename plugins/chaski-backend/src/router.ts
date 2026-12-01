import express from 'express';
import Router from 'express-promise-router';
import type { Knex } from 'knex';
import { publishBootstrap } from './publish';
import { githubPreflight, GithubSettings } from './github';
import { listRepositories, repositoryProtection } from './repositories';
import { engineOverview, retryDelivery } from './engine';
import { acceptWebhook } from './webhook';
import {
  authenticateRunner,
  claimRunnerJob,
  completeRunnerJob,
  heartbeatRunnerJob,
  RunnerSettings,
} from './runner';
import {
  BootstrapError,
  BootstrapIdentity,
  readBootstrap,
  reserveBootstrap,
} from './bootstrap';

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
  runner = { enabled: false },
  authorizeGithub = async () => false,
  publish,
  identify = async () => {
    throw new BootstrapError(401, 'UNAUTHORIZED', 'Inicia sesión.');
  },
}: {
  database: Knex;
  mode: string;
  github?: GithubSettings;
  runner?: RunnerSettings;
  authorizeGithub?: (request: express.Request) => Promise<boolean>;
  identify?: (request: express.Request) => Promise<BootstrapIdentity>;
  publish?: (
    id: string,
    taskId: string,
    identity: BootstrapIdentity,
  ) => ReturnType<typeof publishBootstrap>;
}): Promise<express.Router> {
  const router = Router();
  router.post(
    '/github/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req, res) => {
      try {
        const result = await acceptWebhook(
          database,
          github,
          req.body,
          req.get('X-Hub-Signature-256'),
          req.get('X-GitHub-Delivery'),
          req.get('X-GitHub-Event'),
        );
        res.status(result.replayed ? 200 : 202).json(result);
      } catch (error) {
        if (!(error instanceof BootstrapError)) throw error;
        res
          .status(error.status)
          .json({ code: error.code, message: error.message });
      }
    },
  );
  // Runner protocol: own token, never user sessions or the GitHub PAT (H06.1).
  const runnerRoute =
    (action: (req: express.Request, runnerId: string) => Promise<unknown>) =>
    async (req: express.Request, res: express.Response) => {
      try {
        const runnerId = authenticateRunner(
          runner,
          req.get('authorization'),
          req.get('x-chaski-runner'),
        );
        const value = await action(req, runnerId);
        if (value === undefined) res.status(204).end();
        else res.json(value);
      } catch (error) {
        if (!(error instanceof BootstrapError)) throw error;
        res
          .status(error.status)
          .json({ code: error.code, message: error.message });
      }
    };
  const runnerJson = express.json({ limit: '96kb' });
  router.post(
    '/runner/jobs/claim',
    runnerJson,
    runnerRoute((req, id) => claimRunnerJob(database, runner, id, req.body)),
  );
  router.post(
    '/runner/jobs/:id/heartbeat',
    runnerJson,
    runnerRoute(req =>
      heartbeatRunnerJob(database, req.params.id, req.body?.leaseToken),
    ),
  );
  router.post(
    '/runner/jobs/:id/result',
    runnerJson,
    runnerRoute(req =>
      completeRunnerJob(database, req.params.id, req.body?.leaseToken, req.body),
    ),
  );
  router.use(express.json({ limit: '16kb' }));
  const respond =
    (action: (req: express.Request) => Promise<unknown>) =>
    async (req: express.Request, res: express.Response) => {
      try {
        res.json(await action(req));
      } catch (error) {
        if (!(error instanceof BootstrapError)) throw error;
        res
          .status(error.status)
          .json({ code: error.code, message: error.message });
      }
    };
  router.get(
    '/repositories',
    respond(async req =>
      listRepositories(
        database,
        await identify(req),
        typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
      ),
    ),
  );
  router.get(
    '/repositories/:id/protection',
    respond(async req =>
      repositoryProtection(
        database,
        await identify(req),
        req.params.id,
        github,
      ),
    ),
  );
  router.get(
    '/engine',
    respond(async req => engineOverview(database, await identify(req))),
  );
  router.post(
    '/engine/deliveries/:id/retry',
    respond(async req =>
      retryDelivery(database, await identify(req), req.params.id),
    ),
  );
  router.post('/bootstrap/reservations/:id/publish', async (req, res) => {
    try {
      const identity = await identify(req);
      if (!publish)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Publicador no disponible.',
        );
      res.json(await publish(req.params.id, req.body?.taskId, identity));
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      res
        .status(error.status)
        .json({ code: error.code, message: error.message });
    }
  });
  router.post('/bootstrap/reservations', async (req, res) => {
    try {
      const identity = await identify(req);
      const result = await reserveBootstrap(
        database,
        github,
        identity,
        req.get('Idempotency-Key'),
        req.body,
      );
      res.status(result.replayed ? 200 : 201).json(result);
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      res
        .status(error.status)
        .json({ code: error.code, message: error.message });
    }
  });
  router.get('/bootstrap/reservations/:id', async (req, res) => {
    try {
      res.json(
        await readBootstrap(database, req.params.id, await identify(req)),
      );
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      res
        .status(error.status)
        .json({ code: error.code, message: error.message });
    }
  });
  router.get('/github/preflight', async (req, res) => {
    if (!(await authorizeGithub(req))) {
      res.status(403).json({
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
