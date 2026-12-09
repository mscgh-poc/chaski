import path from 'node:path';
import express from 'express';
import {
  executeMaintenancePlan,
  planMaintenance,
  rotateWorkloadSecret,
} from './maintenance';
import {
  applyFixProposal,
  proposeFix,
  validateManifests,
} from './assistance';
import {
  listDeliveryDemos,
  createDeliveryDemo,
  advanceDeliveryDemo,
} from './deliveryDemo';
import Router from 'express-promise-router';
import type { Knex } from 'knex';
import {
  formatMetricsCsv,
  queryLaboratoryMetrics,
  validateMetricsFormat,
} from './metrics';
import { publishBootstrap } from './publish';
import { claimDevDeployment, updateDevDeployment } from './devDeployment';
import {
  approvePromotion,
  completePromotion,
  listDastRuns,
  listPromotions,
  qaPromotionPreflight,
  recordDastRun,
  requestPromotion,
} from './qaPromotion';
import { readDevHealth } from './devHealth';
import { githubPreflight, GithubSettings } from './github';
import {
  listRepositories,
  pullRequestReview,
  repositoryProtection,
} from './repositories';
import { engineOverview, retryDelivery } from './engine';
import { acceptWebhook } from './webhook';
import {
  authenticateRunner,
  claimRunnerJob,
  completeRunnerJob,
  heartbeatRunnerJob,
  RunnerSettings,
  stageRunnerArtifacts,
} from './runner';
import {
  exportEvidence,
  auditSnapshot,
  retentionPlan,
  holdEvidence,
  purgeEvidence,
  evaluateAndPublishQualityGate,
  sealRunnerEvidence,
  holdRunnerEvidence,
  purgeRunnerEvidence,
} from './evidenceExport';
import {
  createSimulation,
  visibleSimulations,
  presentSimulation,
  simulationEvidence,
} from './simulation';
import { exportRunnerEvidence, listRunnerEvidence } from './evidenceExport';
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
  evidenceRoot,
  devHealthDirectory,
  githubSettings = { enabled: false },
  fixSettings = { enabled: false },
  identify = async () => {
    throw new BootstrapError(401, 'UNAUTHORIZED', 'Inicia sesión.');
  },
}: {
  database: Knex;
  evidenceRoot?: string;
  devHealthDirectory?: string;
  githubSettings?: GithubSettings;
  fixSettings?: {
    enabled: boolean;
    model?: string;
    geminiApiKey?: string;
    geminiModel?: string;
  };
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
    runnerRoute((req, id) =>
      claimRunnerJob(database, runner, id, req.body, Date.now(), githubSettings),
    ),
  );
  router.post(
    '/runner/jobs/:id/heartbeat',
    runnerJson,
    runnerRoute(req =>
      heartbeatRunnerJob(database, req.params.id, req.body?.leaseToken),
    ),
  );
  router.post(
    '/runner/jobs/:id/artifacts',
    express.json({ limit: '4mb' }),
    runnerRoute(req =>
      stageRunnerArtifacts(
        database,
        evidenceRoot,
        req.params.id,
        req.body?.leaseToken,
        req.body,
      ),
    ),
  );
  router.post(
    '/runner/jobs/:id/result',
    runnerJson,
    runnerRoute(req =>
      completeRunnerJob(
        database,
        req.params.id,
        req.body?.leaseToken,
        req.body,
        Date.now(),
        evidenceRoot,
        githubSettings,
      ),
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
    '/metrics',
    respond(async req =>
      queryLaboratoryMetrics(database, await identify(req), {
        windowDays: Number(req.query.windowDays) || 7,
        environment:
          typeof req.query.environment === 'string'
            ? req.query.environment
            : 'prod-local',
        origin:
          typeof req.query.origin === 'string'
            ? req.query.origin
            : 'REAL_LOCAL',
        page: Number(req.query.page) || 1,
        pageSize: Number(req.query.pageSize) || 20,
      }),
    ),
  );
  router.get('/metrics/export', async (req, res) => {
    try {
      const format = validateMetricsFormat(req.query.format);
      const snapshot = await queryLaboratoryMetrics(
        database,
        await identify(req),
        {
          windowDays: Number(req.query.windowDays) || 7,
          environment:
            typeof req.query.environment === 'string'
              ? req.query.environment
              : 'prod-local',
          origin:
            typeof req.query.origin === 'string'
              ? req.query.origin
              : 'REAL_LOCAL',
        },
      );
      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="chaski-metrics-${snapshot.origin.toLowerCase()}.csv"`,
        );
        res.send(formatMetricsCsv(snapshot));
        return;
      }
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="chaski-metrics-${snapshot.origin.toLowerCase()}.json"`,
      );
      res.json(snapshot);
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      res
        .status(error.status)
        .json({ code: error.code, message: error.message });
    }
  });
  router.get(
    '/evidence/audit',
    respond(async req => auditSnapshot(database, await identify(req))),
  );
  router.post(
    '/operations/campaign-plans',
    respond(async req =>
      planMaintenance(
        database,
        await identify(req),
        req.get('Idempotency-Key'),
        req.body,
      ),
    ),
  );
  router.post(
    '/operations/campaign-plans/:id/execute',
    respond(async req =>
      executeMaintenancePlan(
        database,
        await identify(req),
        githubSettings.enabled ? githubSettings : github,
        req.params.id,
      ),
    ),
  );
  router.post(
    '/operations/secrets/rotate',
    respond(async req => {
      const secretsRoot = evidenceRoot
        ? path.resolve(evidenceRoot, '../..', 'runtime/secrets')
        : path.resolve(process.cwd(), 'chaski/runtime/secrets');
      return rotateWorkloadSecret(
        database,
        await identify(req),
        secretsRoot,
        String(req.body?.serviceName ?? ''),
      );
    }),
  );
  router.get(
    '/delivery-demos',
    respond(async req => ({
      items: await listDeliveryDemos(database, await identify(req)),
    })),
  );
  router.post(
    '/fix/proposals',
    respond(async req =>
      proposeFix(await identify(req), req.body, fixSettings),
    ),
  );
  router.post(
    '/fix/apply',
    respond(async req =>
      applyFixProposal(
        database,
        await identify(req),
        githubSettings.enabled ? githubSettings : github,
        req.body ?? {},
      ),
    ),
  );
  router.post(
    '/operations/validate-manifests',
    respond(async req => {
      const identity = await identify(req);
      if (
        !identity.ownershipEntityRefs.includes(
          'group:default/chaski-operations',
        )
      )
        throw new BootstrapError(403, 'FORBIDDEN', 'Se requiere operador.');
      return validateManifests(req.body?.manifests);
    }),
  );
  router.post(
    '/delivery-demos',
    respond(async req => {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      return createDeliveryDemo(
        database,
        evidenceRoot,
        await identify(req),
        req.get('Idempotency-Key'),
        req.body?.sourceRunId,
      );
    }),
  );
  router.post(
    '/delivery-demos/:id/actions',
    respond(async req =>
      advanceDeliveryDemo(
        database,
        await identify(req),
        req.params.id,
        req.body,
      ),
    ),
  );
  router.get(
    '/evidence/runs',
    respond(async req => ({
      items: await listRunnerEvidence(database, await identify(req)),
    })),
  );
  router.get(
    '/evidence/runs/:id/receipt',
    respond(async req => {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      const bundle = await exportRunnerEvidence(
        database,
        evidenceRoot,
        await identify(req),
        req.params.id,
      );
      return {
        origin: 'REAL_LOCAL',
        manifest: bundle.manifest,
        manifestHash: bundle.manifestHash,
        zipHash: bundle.zipHash,
      };
    }),
  );
  router.post(
    '/evidence/runs/:id/recover',
    respond(async req => {
      const identity = await identify(req);
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      const job = await database('engine_job as j')
        .join('bootstrap_operation as b', 'b.id', 'j.repository_id')
        .where('j.id', req.params.id)
        .where('b.status', 'COMPLETED')
        .modify(q => {
          if (
            !identity.ownershipEntityRefs.includes(
              'group:default/chaski-operations',
            )
          )
            q.where(x =>
              x
                .where('b.actor_ref', identity.userEntityRef)
                .orWhereIn('b.group_ref', identity.ownershipEntityRefs),
            );
        })
        .select('j.id', 'j.state', 'j.type')
        .first();
      if (
        !job ||
        !['pipeline.pr', 'pipeline.merge'].includes(job.type) ||
        !['SUCCEEDED', 'FAILED', 'ERROR', 'TIMEOUT'].includes(job.state)
      )
        throw new BootstrapError(
          404,
          'NOT_FOUND',
          'Ejecución real no disponible.',
        );
      await sealRunnerEvidence(database, evidenceRoot, job.id);
      return { id: job.id, recovered: true };
    }),
  );
  router.post(
    '/evidence/runs/:id/hold',
    respond(async req =>
      holdRunnerEvidence(
        database,
        await identify(req),
        req.params.id,
        req.body?.reason,
      ),
    ),
  );
  router.post(
    '/evidence/runs/:id/purge',
    respond(async req => {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      return purgeRunnerEvidence(
        database,
        evidenceRoot,
        await identify(req),
        req.params.id,
        req.body?.days ?? 30,
      );
    }),
  );
  router.get('/evidence/runs/:id/archive', async (req, res) => {
    try {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      const bundle = await exportRunnerEvidence(
        database,
        evidenceRoot,
        await identify(req),
        req.params.id,
      );
      res.setHeader('content-type', 'application/zip');
      res.setHeader(
        'content-disposition',
        `attachment; filename="REAL_LOCAL-${req.params.id}.zip"`,
      );
      res.setHeader('x-chaski-zip-sha256', bundle.zipHash);
      res.setHeader('x-chaski-manifest-sha256', bundle.manifestHash);
      res.setHeader('cache-control', 'no-store');
      res.send(bundle.zip);
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      res
        .status(error.status)
        .json({ code: error.code, message: error.message });
    }
  });
  router.get(
    '/evidence/retention',
    respond(async req =>
      retentionPlan(
        database,
        await identify(req),
        req.query.days === undefined ? 30 : Number(req.query.days),
      ),
    ),
  );
  router.post(
    '/simulations/:id/hold',
    respond(async req =>
      holdEvidence(
        database,
        await identify(req),
        req.params.id,
        req.body?.reason,
      ),
    ),
  );
  router.post(
    '/simulations/:id/purge',
    respond(async req => {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      return purgeEvidence(
        database,
        evidenceRoot,
        await identify(req),
        req.params.id,
        req.body?.days ?? 30,
      );
    }),
  );
  router.get('/simulations/:id/archive', async (req, res) => {
    try {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      const result = await exportEvidence(
        database,
        evidenceRoot,
        await identify(req),
        req.params.id,
      );
      res.setHeader('content-type', 'application/zip');
      res.setHeader(
        'content-disposition',
        `attachment; filename="SIMULATED-${req.params.id}.zip"`,
      );
      res.setHeader('cache-control', 'no-store');
      res.send(result.zip);
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      res
        .status(error.status)
        .json({ code: error.code, message: error.message });
    }
  });
  router.post(
    '/runner/jobs/:id/quality-gate',
    respond(async req => {
      const identity = await identify(req);
      const job = await database('engine_job as j')
        .join('bootstrap_operation as b', 'b.id', 'j.repository_id')
        .where('j.id', req.params.id)
        .modify(q => {
          if (
            !identity.ownershipEntityRefs.includes(
              'group:default/chaski-operations',
            )
          )
            q.where(x =>
              x
                .where('b.actor_ref', identity.userEntityRef)
                .orWhereIn('b.group_ref', identity.ownershipEntityRefs),
            );
        })
        .select('j.*', 'b.owner', 'b.name')
        .first();
      if (!job)
        throw new BootstrapError(404, 'NOT_FOUND', 'Ejecución no encontrada.');
      if (
        !['pipeline.pr', 'pipeline.merge'].includes(job.type) ||
        !['SUCCEEDED', 'FAILED', 'ERROR', 'TIMEOUT'].includes(job.state)
      )
        return {
          status: 'PENDING',
          reason:
            'La ejecución no corresponde a un resultado actual del runner.',
          sha: job.head_sha,
        };
      if (!job.result)
        throw new BootstrapError(
          409,
          'RESULT_PENDING',
          'El runner aún no registra resultados.',
        );
      const gate = await evaluateAndPublishQualityGate(
        database,
        job,
        githubSettings,
        evidenceRoot,
      );
      return gate;
    }),
  );
  router.get(
    '/simulations',
    respond(async req => ({
      items: (
        await visibleSimulations(database, await identify(req))
          .orderBy('created_at', 'desc')
          .limit(30)
      ).map(presentSimulation),
    })),
  );
  router.post(
    '/simulations',
    respond(async req => {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      return createSimulation(
        database,
        evidenceRoot,
        await identify(req),
        req.get('Idempotency-Key'),
        req.body,
      );
    }),
  );
  router.get(
    '/simulations/:id/evidence',
    respond(async req => {
      if (!evidenceRoot)
        throw new BootstrapError(
          503,
          'UNAVAILABLE',
          'Evidencias no configuradas.',
        );
      return simulationEvidence(
        database,
        evidenceRoot,
        await identify(req),
        req.params.id,
      );
    }),
  );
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
    '/pull-requests/:repositoryId/:number',
    respond(async req =>
      pullRequestReview(
        database,
        await identify(req),
        githubSettings.enabled ? githubSettings : github,
        req.params.repositoryId,
        Number(req.params.number),
      ),
    ),
  );
  router.get(
    '/engine',
    respond(async req => {
      const identity = await identify(req);
      const [overview, devHealth] = await Promise.all([
        engineOverview(database, identity),
        readDevHealth(database, identity, devHealthDirectory),
      ]);
      return { ...overview, devHealth };
    }),
  );
  router.post(
    '/deployments/dev/claim',
    respond(async req =>
      claimDevDeployment(database, await identify(req), githubSettings, evidenceRoot),
    ),
  );
  router.post(
    '/deployments/dev/:id/status',
    respond(async req =>
      updateDevDeployment(database, await identify(req), req.params.id, req.body),
    ),
  );
  router.get(
    '/deployments/qa/:id/preflight',
    respond(async req =>
      qaPromotionPreflight(
        database,
        await identify(req),
        req.params.id,
        evidenceRoot,
        typeof req.query.configDigest === 'string'
          ? req.query.configDigest
          : undefined,
      ),
    ),
  );
  router.get(
    '/dast/runs',
    respond(async req => ({
      items: await listDastRuns(database, await identify(req)),
    })),
  );
  router.post(
    '/dast/runs',
    respond(async req =>
      recordDastRun(database, await identify(req), req.body),
    ),
  );
  router.get(
    '/promotions',
    respond(async req => ({
      items: await listPromotions(database, await identify(req)),
    })),
  );
  router.post(
    '/promotions',
    respond(async req =>
      requestPromotion(database, await identify(req), req.body, evidenceRoot),
    ),
  );
  router.post(
    '/promotions/:id/approve',
    respond(async req =>
      approvePromotion(database, await identify(req), req.params.id, req.body),
    ),
  );
  router.post(
    '/promotions/:id/complete',
    respond(async req =>
      completePromotion(database, await identify(req), req.params.id, req.body),
    ),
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
