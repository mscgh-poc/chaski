export interface GithubSettings {
  enabled: boolean;
  owner?: string;
  repoPrefix?: string;
  token?: string;
  webhookSecret?: string;
}

/** Read-only preflight. Write capabilities require an actual H04 bootstrap. */
export async function githubPreflight(
  settings: GithubSettings,
  request: typeof fetch = fetch,
) {
  const pending = {
    repositoryCreation: 'PENDING',
    contents: 'PENDING',
    pullRequests: 'PENDING',
    commitStatuses: 'PENDING',
    branchProtection: 'PENDING',
  };
  if (!settings.enabled)
    return {
      status: 'DISABLED',
      reason: 'GitHub no está habilitado.',
      capabilities: pending,
    };
  if (!settings.token || !settings.owner || !settings.repoPrefix) {
    return {
      status: 'BLOCKED',
      reason: 'Faltan token, owner o prefijo autorizados.',
      capabilities: pending,
    };
  }
  if (
    !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(settings.owner) ||
    !/^chaski-[a-z0-9-]*$/.test(settings.repoPrefix) ||
    settings.repoPrefix.length > 40
  ) {
    return {
      status: 'BLOCKED',
      reason: 'Owner o prefijo inválido; el prefijo debe comenzar por chaski-.',
      capabilities: pending,
    };
  }
  const get = async (route: string) => {
    const response = await request(`https://api.github.com${route}`, {
      headers: {
        authorization: `Bearer ${settings.token}`,
        accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  };
  try {
    const identity = await get('/user');
    const owner = await get(`/users/${settings.owner}`);
    if (
      owner.type === 'User' &&
      identity.login?.toLowerCase() !== settings.owner.toLowerCase()
    ) {
      return {
        status: 'BLOCKED',
        reason: 'La identidad del token no es el owner personal configurado.',
        capabilities: pending,
      };
    }
    if (owner.type === 'Organization') {
      const membership = await get(`/user/memberships/orgs/${settings.owner}`);
      if (membership.state !== 'active') throw new Error('membership');
    } else if (owner.type !== 'User') {
      throw new Error('owner type');
    }
    return {
      status: 'IDENTITY_VERIFIED',
      owner: settings.owner,
      repoPrefix: settings.repoPrefix,
      reason:
        'Identidad comprobada. La capacidad de escribir y la protección de rama aún requieren validación real.',
      capabilities: pending,
    };
  } catch {
    // Never include upstream response bodies or error messages that may contain credentials.
    return {
      status: 'BLOCKED',
      reason:
        'No se pudo verificar GitHub: revisa conexión, token y acceso al owner.',
      capabilities: pending,
    };
  }
}
