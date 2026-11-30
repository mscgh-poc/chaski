import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  composeFile,
  composeProject,
  envFile,
  loadEnvFile,
  readEnvFile,
  run,
} from './common.mjs';

const keycloakBaseUrl = () =>
  `http://127.0.0.1:${process.env.KEYCLOAK_PORT}/realms/chaski`;

function randomSecret() {
  return crypto.randomBytes(32).toString('base64url');
}

function setLocalEnv(values) {
  const existing = fs.readFileSync(envFile, 'utf8').replace(/\r?\n$/, '');
  const lines = existing.split(/\r?\n/);
  for (const [key, value] of Object.entries(values)) {
    if (process.env[key]?.trim()) continue;
    const index = lines.findIndex(line => line.startsWith(`${key}=`));
    const valueLine = `${key}=${value}`;
    if (index >= 0) lines[index] = valueLine;
    else lines.push(valueLine);
    process.env[key] = value;
  }
  fs.writeFileSync(envFile, `${lines.join('\n')}\n`, { mode: 0o600 });
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(
      `Keycloak respondió HTTP ${response.status} en ${new URL(url).pathname}.`,
    );
  }
  return response.json();
}

async function waitForKeycloak() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(
        `${keycloakBaseUrl()}/.well-known/openid-configuration`,
      );
      if (response.ok) return;
    } catch {
      // Keycloak is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(
    'Keycloak no publicó su metadata OIDC dentro de 90 segundos.',
  );
}

async function adminToken() {
  const form = new URLSearchParams({
    grant_type: 'password',
    client_id: 'admin-cli',
    username: process.env.KEYCLOAK_ADMIN_USERNAME,
    password: process.env.KEYCLOAK_ADMIN_PASSWORD,
  });
  const response = await fetch(
    `http://127.0.0.1:${process.env.KEYCLOAK_PORT}/realms/master/protocol/openid-connect/token`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form,
    },
  );
  if (!response.ok)
    throw new Error(
      `No se obtuvo sesión administrativa de Keycloak (HTTP ${response.status}).`,
    );
  return (await response.json()).access_token;
}

async function provisionUsers(token) {
  const headers = {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
  };
  const users = [
    ['developer', 'Developer', 'Demo', 'chaski-development'],
    ['operator', 'Operator', 'Demo', 'chaski-operations'],
    ['approver', 'Approver', 'Demo', 'chaski-approvers'],
    ['viewer', 'Viewer', 'Demo', 'chaski-viewers'],
  ];
  for (const [username, firstName, lastName, group] of users) {
    const found = await fetchJson(
      `${keycloakBaseUrl().replace(
        '/realms/chaski',
        '',
      )}/admin/realms/chaski/users?username=${username}&exact=true`,
      { headers },
    );
    let userId = found[0]?.id;
    if (!userId) {
      const create = await fetch(
        `${keycloakBaseUrl().replace(
          '/realms/chaski',
          '',
        )}/admin/realms/chaski/users`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            username,
            email: `${username}@chaski.invalid`,
            firstName,
            lastName,
            enabled: true,
            emailVerified: true,
            groups: [group],
          }),
        },
      );
      if (create.status !== 201)
        throw new Error(
          `No se pudo crear la identidad ${username} (HTTP ${create.status}).`,
        );
      const created = await fetchJson(
        `${keycloakBaseUrl().replace(
          '/realms/chaski',
          '',
        )}/admin/realms/chaski/users?username=${username}&exact=true`,
        { headers },
      );
      userId = created[0]?.id;
    }
    if (!userId)
      throw new Error(`Keycloak no devolvió el identificador de ${username}.`);
    const password = process.env[`KEYCLOAK_${username.toUpperCase()}_PASSWORD`];
    const reset = await fetch(
      `${keycloakBaseUrl().replace(
        '/realms/chaski',
        '',
      )}/admin/realms/chaski/users/${userId}/reset-password`,
      {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          type: 'password',
          value: password,
          temporary: false,
        }),
      },
    );
    if (reset.status !== 204)
      throw new Error(
        `No se pudo actualizar la credencial de ${username} (HTTP ${reset.status}).`,
      );
  }
}

async function configureClientSecret(token) {
  const headers = { authorization: `Bearer ${token}` };
  const adminBase = keycloakBaseUrl().replace('/realms/chaski', '');
  const clients = await fetchJson(
    `${adminBase}/admin/realms/chaski/clients?clientId=chaski-backstage`,
    { headers },
  );
  const clientId = clients[0]?.id;
  if (!clientId)
    throw new Error(
      'El realm importado no contiene el cliente chaski-backstage.',
    );
  const secret = await fetchJson(
    `${adminBase}/admin/realms/chaski/clients/${clientId}/client-secret`,
    { headers },
  );
  if (!secret.value)
    throw new Error('Keycloak no devolvió el secreto OIDC del cliente.');
  if (
    process.env.AUTH_OIDC_CLIENT_SECRET &&
    process.env.AUTH_OIDC_CLIENT_SECRET !== secret.value
  ) {
    throw new Error(
      'El secreto OIDC local no coincide con Keycloak; actualiza AUTH_OIDC_CLIENT_SECRET antes de continuar.',
    );
  }
  const configure = await fetch(
    `${adminBase}/admin/realms/chaski/clients/${clientId}`,
    {
      method: 'PUT',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({
        redirectUris: [
          `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/auth/oidc/handler/frame`,
        ],
        webOrigins: [`http://localhost:${process.env.CHASKI_FRONTEND_PORT}`],
      }),
    },
  );
  if (configure.status !== 204)
    throw new Error('No se pudieron configurar los callbacks OIDC locales.');
  setLocalEnv({ AUTH_OIDC_CLIENT_SECRET: secret.value });
}

try {
  loadEnvFile({ required: true });
  const values = readEnvFile();
  setLocalEnv({
    KEYCLOAK_PORT: values.KEYCLOAK_PORT || '8080',
    KEYCLOAK_ADMIN_USERNAME: values.KEYCLOAK_ADMIN_USERNAME || 'chaski-admin',
    KEYCLOAK_ADMIN_PASSWORD: values.KEYCLOAK_ADMIN_PASSWORD || randomSecret(),
    KEYCLOAK_DEVELOPER_PASSWORD:
      values.KEYCLOAK_DEVELOPER_PASSWORD || randomSecret(),
    KEYCLOAK_OPERATOR_PASSWORD:
      values.KEYCLOAK_OPERATOR_PASSWORD || randomSecret(),
    KEYCLOAK_APPROVER_PASSWORD:
      values.KEYCLOAK_APPROVER_PASSWORD || randomSecret(),
    KEYCLOAK_VIEWER_PASSWORD: values.KEYCLOAK_VIEWER_PASSWORD || randomSecret(),
    AUTH_OIDC_CLIENT_ID: values.AUTH_OIDC_CLIENT_ID || 'chaski-backstage',
    AUTH_OIDC_METADATA_URL:
      values.AUTH_OIDC_METADATA_URL ||
      `http://localhost:${
        values.KEYCLOAK_PORT || '8080'
      }/realms/chaski/.well-known/openid-configuration`,
    AUTH_SESSION_SECRET: values.AUTH_SESSION_SECRET || randomSecret(),
  });
  const result = run(
    'docker',
    [
      'compose',
      '--project-name',
      composeProject,
      '--env-file',
      envFile,
      '--file',
      composeFile,
      'up',
      '--detach',
      '--wait',
      '--wait-timeout',
      '120',
      'keycloak',
    ],
    { timeout: 140_000, stdio: 'inherit' },
  );
  if (result.error)
    throw new Error(
      `No se pudo ejecutar Docker Compose: ${result.error.message}`,
    );
  if (result.status !== 0) process.exit(result.status ?? 1);
  await waitForKeycloak();
  const token = await adminToken();
  await provisionUsers(token);
  await configureClientSecret(token);
  console.log(
    'Keycloak local está listo: realm chaski y cuatro identidades aprovisionadas.',
  );
} catch (error) {
  console.error(`No se inició la identidad local: ${error.message}`);
  process.exitCode = 1;
}
