import {
  BackstageIdentityApi,
  createApiRef,
  OpenIdConnectApi,
  ProfileInfoApi,
  SessionApi,
} from '@backstage/core-plugin-api';
import { OAuth2 } from '@backstage/core-app-api';
import { SignInPage } from '@backstage/core-components';
import {
  ApiBlueprint,
  configApiRef,
  createFrontendModule,
  discoveryApiRef,
  oauthRequestApiRef,
} from '@backstage/frontend-plugin-api';
import { SignInPageBlueprint } from '@backstage/plugin-app-react';

const keycloakAuthApiRef = createApiRef<
  OpenIdConnectApi & ProfileInfoApi & BackstageIdentityApi & SessionApi
>({ id: 'auth.chaski-keycloak' });

const keycloakAuthApi = ApiBlueprint.make({
  name: 'chaski-keycloak',
  params: defineParams =>
    defineParams({
      api: keycloakAuthApiRef,
      deps: {
        discoveryApi: discoveryApiRef,
        oauthRequestApi: oauthRequestApiRef,
        configApi: configApiRef,
      },
      factory: ({ discoveryApi, oauthRequestApi, configApi }) =>
        OAuth2.create({
          configApi,
          discoveryApi,
          oauthRequestApi,
          environment: configApi.getOptionalString('auth.environment'),
          provider: { id: 'oidc', title: 'Acceso corporativo (Keycloak)', icon: () => null },
          defaultScopes: ['openid', 'profile', 'email'],
        }),
    }),
});

const keycloakSignInPage = SignInPageBlueprint.make({
  params: {
    loader: async () => props =>
      (
        <div className="chaski-signin-shell">
          <SignInPage
            {...props}
            title="Chaski · Portal de ingeniería"
            align="center"
            provider={{
              id: 'chaski-keycloak',
              title: 'Acceso con Keycloak',
              message:
                'Autentícate con tu cuenta de Chaski (developer, operator, approver o viewer) para acceder al catálogo, pipelines y despliegues.',
              apiRef: keycloakAuthApiRef,
            }}
          />
        </div>
      ),
  },
});

export const keycloakModule = createFrontendModule({
  pluginId: 'app',
  extensions: [keycloakAuthApi, keycloakSignInPage],
});
