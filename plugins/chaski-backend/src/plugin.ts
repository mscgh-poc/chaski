import {
  coreServices,
  createBackendPlugin,
  resolvePackagePath,
} from '@backstage/backend-plugin-api';
import { createRouter } from './router';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import { publishBootstrap } from './publish';
import { pollRepositories } from './poller';
import { runEngine } from './engine';

/**
 * chaskiPlugin backend plugin
 *
 * @public
 */
export const chaskiPlugin = createBackendPlugin({
  pluginId: 'chaski',
  register(env) {
    env.registerInit({
      deps: {
        config: coreServices.rootConfig,
        database: coreServices.database,
        httpRouter: coreServices.httpRouter,
        httpAuth: coreServices.httpAuth,
        userInfo: coreServices.userInfo,
        auth: coreServices.auth,
        catalog: catalogServiceRef,
        scheduler: coreServices.scheduler,
      },
      async init({
        config,
        database,
        httpRouter,
        httpAuth,
        userInfo,
        auth,
        catalog,
        scheduler,
      }) {
        const github = {
          enabled: config.getOptionalBoolean('chaski.github.enabled') ?? false,
          owner: config.getOptionalString('chaski.github.owner'),
          repoPrefix: config.getOptionalString('chaski.github.repoPrefix'),
          token: config.getOptionalString('chaski.github.token'),
          webhookSecret: config.getOptionalString(
            'chaski.github.webhookSecret',
          ),
        };
        const runner = {
          enabled: config.getOptionalBoolean('chaski.runner.enabled') ?? false,
          token: config.getOptionalString('chaski.runner.token'),
          capabilities: config.getOptionalStringArray(
            'chaski.runner.capabilities',
          ) ?? ['build'],
        };
        const client = await database.getClient();
        if (!database.migrations?.skip) {
          await client.migrate.latest({
            directory: resolvePackagePath(import.meta.url, 'migrations'),
          });
        }

        await client('chaski_metadata')
          .insert({
            key: 'profile',
            value: JSON.stringify({
              mode: 'local',
              seededBy: 'chaski-backend',
            }),
          })
          .onConflict('key')
          .ignore();

        httpRouter.addAuthPolicy({ path: '/health', allow: 'unauthenticated' });
        httpRouter.addAuthPolicy({
          path: '/github/webhook',
          allow: 'unauthenticated',
        });
        // Authenticated inside the route with the runner's own token.
        httpRouter.addAuthPolicy({ path: '/runner', allow: 'unauthenticated' });
        await scheduler.scheduleTask({
          id: 'github-poller-v1',
          frequency: { seconds: 45 },
          timeout: { minutes: 3 },
          fn: async () => pollRepositories(client, github),
        });
        await scheduler.scheduleTask({
          id: 'engine-contract-v1',
          frequency: { seconds: 5 },
          timeout: { seconds: 30 },
          fn: async () => runEngine(client),
        });
        httpRouter.addAuthPolicy({
          path: '/capabilities',
          allow: 'unauthenticated',
        });
        httpRouter.use(
          await createRouter({
            database: client,
            evidenceRoot: resolvePackagePath(
              import.meta.url,
              '../../chaski/evidence/bundles',
            ),
            devHealthDirectory: resolvePackagePath(
              import.meta.url,
              '../../chaski/runtime/gitops',
            ),
            githubSettings: github,
            fixSettings: {
              enabled: config.getOptionalBoolean('chaski.fix.enabled') ?? false,
              model: config.getOptionalString('chaski.fix.model'),
            },
            mode: config.getOptionalString('chaski.mode') ?? 'local',
            publish: (operationId, taskId, identity) =>
              publishBootstrap({
                database: client,
                settings: github,
                identity,
                operationId,
                taskId,
                root: resolvePackagePath(import.meta.url, '../../chaski'),
                register: async url => {
                  const credentials = await auth.getOwnServiceCredentials();
                  if (
                    !(await catalog.getLocationByRef(`url:${url}`, {
                      credentials,
                    }))
                  ) {
                    try {
                      await catalog.addLocation(
                        { type: 'url', target: url },
                        { credentials },
                      );
                    } catch (error) {
                      if (
                        !(await catalog.getLocationByRef(`url:${url}`, {
                          credentials,
                        }))
                      )
                        throw error;
                    }
                  }
                },
              }),
            github,
            runner,
            authorizeGithub: async req => {
              const credentials = await httpAuth.credentials(req, {
                allow: ['user'],
              });
              const identity = await userInfo.getUserInfo(credentials);
              return identity.ownershipEntityRefs.includes(
                'group:default/chaski-operations',
              );
            },
            identify: async req =>
              userInfo.getUserInfo(
                await httpAuth.credentials(req, { allow: ['user'] }),
              ),
          }),
        );
      },
    });
  },
});
