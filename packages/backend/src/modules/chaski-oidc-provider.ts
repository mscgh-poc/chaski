import { createBackendModule } from '@backstage/backend-plugin-api';
import {
  authProvidersExtensionPoint,
  createOAuthProviderFactory,
} from '@backstage/plugin-auth-node';
import { oidcAuthenticator } from '@backstage/plugin-auth-backend-module-oidc-provider';

const oidcUsernameAnnotation = 'chaski.io/oidc-username';

/**
 * Maps a Keycloak-verified preferred_username to an existing Catalog User.
 * It intentionally has no fallback: an identity absent from the local Catalog
 * cannot receive a Backstage token or privileges merely through an email claim.
 */
export const chaskiOidcProvider = createBackendModule({
  pluginId: 'auth',
  moduleId: 'chaski-oidc-provider',
  register(env) {
    env.registerInit({
      deps: { providers: authProvidersExtensionPoint },
      async init({ providers }) {
        providers.registerProvider({
          providerId: 'oidc',
          factory: createOAuthProviderFactory({
            authenticator: oidcAuthenticator,
            async signInResolver(info, ctx) {
              const username =
                info.result.fullProfile.userinfo.preferred_username;
              if (
                typeof username !== 'string' ||
                !/^[a-z][a-z0-9-]{1,62}$/.test(username)
              ) {
                throw new Error(
                  'La identidad OIDC no incluye un preferred_username válido.',
                );
              }
              return ctx.signInWithCatalogUser({
                annotations: { [oidcUsernameAnnotation]: username },
              });
            },
          }),
        });
      },
    });
  },
});
