import { createBackendModule } from '@backstage/backend-plugin-api';
import { AuthorizeResult } from '@backstage/plugin-permission-common';
import { policyExtensionPoint } from '@backstage/plugin-permission-node/alpha';

/** Temporary guest policy until H02.3 installs role-aware Chaski permissions. */
export const chaskiReadOnlyPolicy = createBackendModule({
  pluginId: 'permission',
  moduleId: 'chaski-read-only-policy',
  register(env) {
    env.registerInit({
      deps: { policy: policyExtensionPoint },
      async init({ policy }) {
        policy.setPolicy({
          async handle({ permission }) {
            return {
              result:
                permission.attributes.action === 'read'
                  ? AuthorizeResult.ALLOW
                  : AuthorizeResult.DENY,
            };
          },
        });
      },
    });
  },
});
