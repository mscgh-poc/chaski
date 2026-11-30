import {
  coreServices,
  createBackendPlugin,
  resolvePackagePath,
} from '@backstage/backend-plugin-api';
import { createRouter } from './router';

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
      },
      async init({ config, database, httpRouter, httpAuth, userInfo }) {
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
          path: '/capabilities',
          allow: 'unauthenticated',
        });
        httpRouter.use(
          await createRouter({
            database: client,
            mode: config.getOptionalString('chaski.mode') ?? 'local',
            github: {
              enabled:
                config.getOptionalBoolean('chaski.github.enabled') ?? false,
              owner: config.getOptionalString('chaski.github.owner'),
              repoPrefix: config.getOptionalString('chaski.github.repoPrefix'),
              token: config.getOptionalString('chaski.github.token'),
            },
            authorizeGithub: async req => {
              const credentials = await httpAuth.credentials(req, {
                allow: ['user'],
              });
              const identity = await userInfo.getUserInfo(credentials);
              return identity.ownershipEntityRefs.includes(
                'group:default/chaski-operations',
              );
            },
          }),
        );
      },
    });
  },
});
