import { useEffect, useState } from 'react';
import {
  BackstageIdentityApi,
  createApiRef,
  OpenIdConnectApi,
  ProfileInfoApi,
  SessionApi,
} from '@backstage/core-plugin-api';
import { UserIdentity } from '@backstage/core-components';
import { OAuth2 } from '@backstage/core-app-api';
import {
  ApiBlueprint,
  configApiRef,
  createFrontendModule,
  discoveryApiRef,
  oauthRequestApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import {
  SignInPageBlueprint,
  SignInPageProps,
} from '@backstage/plugin-app-react';
import { LogoIcon } from '../nav/LogoIcon';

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
          provider: { id: 'oidc', title: 'Keycloak SSO', icon: () => null },
          defaultScopes: ['openid', 'profile', 'email'],
        }),
    }),
});

function ChaskiSignInPage({ onSignInSuccess }: SignInPageProps) {
  const authApi = useApi(keycloakAuthApiRef);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Sign in · Chaski';
    let mounted = true;
    authApi
      .getBackstageIdentity({ optional: true })
      .then(async identity => {
        if (mounted && identity) {
          const profile = await authApi.getProfile({ optional: true });
          onSignInSuccess(
            UserIdentity.create({
              identity: identity.identity,
              authApi,
              profile,
            }),
          );
        }
      })
      .catch(() => {
        // Not signed in yet
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [authApi, onSignInSuccess]);

  async function handleSignIn() {
    setSigningIn(true);
    setError(null);
    try {
      const identity = await authApi.getBackstageIdentity({
        instantPopup: true,
      });
      if (identity) {
        const profile = await authApi.getProfile({ optional: true });
        onSignInSuccess(
          UserIdentity.create({
            identity: identity.identity,
            authApi,
            profile,
          }),
        );
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Sign-in failed. Please try again.',
      );
      setSigningIn(false);
    }
  }

  return (
    <main className="chaski-signin-page">
      <div className="chaski-signin-card">
        <div className="chaski-signin-header">
          <div className="chaski-signin-mark" aria-hidden="true">
            <LogoIcon />
          </div>
          <h1>Sign in to Chaski</h1>
          <p className="chaski-signin-sub">Internal Developer Platform</p>
        </div>

        {error && (
          <p role="alert" className="chaski-alert chaski-alert--danger">
            {error}
          </p>
        )}

        <button
          type="button"
          className="chaski-btn chaski-btn--primary chaski-signin-cta"
          disabled={loading || signingIn}
          onClick={handleSignIn}
        >
          {signingIn ? 'Redirecting…' : 'Sign In'}
        </button>

        <p className="chaski-signin-foot">Continue with Keycloak SSO</p>
      </div>
    </main>
  );
}

const keycloakSignInPage = SignInPageBlueprint.make({
  params: {
    loader: async () => ChaskiSignInPage,
  },
});

export const keycloakModule = createFrontendModule({
  pluginId: 'app',
  extensions: [keycloakAuthApi, keycloakSignInPage],
});
