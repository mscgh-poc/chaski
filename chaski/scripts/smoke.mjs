import { loadEnvFile, requiredEnvironmentProblems } from './common.mjs';

loadEnvFile({ required: true });
const problems = requiredEnvironmentProblems();
if (problems.length) {
  console.error(`Smoke test detenido: ${problems.join(' ')}`);
  process.exit(1);
}

const frontendUrl = `http://localhost:${process.env.CHASKI_FRONTEND_PORT}`;
const backendUrl = `http://127.0.0.1:${process.env.CHASKI_BACKEND_PORT}`;
let failures = 0;

async function check(name, operation) {
  try {
    const result = await operation();
    console.log(`[${result ? 'OK' : 'ERROR'}] ${name}`);
    if (!result) failures += 1;
  } catch (error) {
    console.log(`[ERROR] ${name}: ${error.name ?? 'Error'}`);
    failures += 1;
  }
}

await check('frontend Chaski y sin secretos backend', async () => {
  const response = await fetch(frontendUrl);
  const html = await response.text();
  return (
    response.ok &&
    html.includes('<title>Chaski</title>') &&
    !html.includes(process.env.POSTGRES_PASSWORD) &&
    !html.includes('POSTGRES_PASSWORD') &&
    !html.includes('GITHUB_TOKEN')
  );
});

await check('API health con PostgreSQL', async () => {
  const response = await fetch(`${backendUrl}/api/chaski/health`);
  const body = await response.json();
  return (
    response.status === 200 &&
    body.service === 'chaski' &&
    body.checks?.database === 'ok'
  );
});

await check('API capabilities', async () => {
  const response = await fetch(`${backendUrl}/api/chaski/capabilities`);
  const body = await response.json();
  return (
    response.status === 200 &&
    body.mode === 'local' &&
    body.database === 'ready' &&
    body.status === 'ready'
  );
});

await check('guest lee el catálogo y no puede crear entidades', async () => {
  const guestResponse = await fetch(`${backendUrl}/api/auth/guest/refresh`);
  if (!guestResponse.ok) return false;
  const guest = await guestResponse.json();
  const catalogResponse = await fetch(
    `${backendUrl}/api/catalog/entities/by-name/component/default/chaski-portal`,
    { headers: { authorization: `Bearer ${guest.backstageIdentity.token}` } },
  );
  if (!catalogResponse.ok) return false;
  const entity = await catalogResponse.json();
  const expectedRelations = new Map([
    ['ownedBy', 'group:default/chaski-development'],
    ['partOf', 'system:default/chaski-demo'],
    ['providesApi', 'api:default/chaski-status-api'],
    ['dependsOn', 'resource:default/chaski-postgres'],
  ]);
  if (entity.metadata?.name !== 'chaski-portal') {
    return false;
  }
  for (const [type, targetRef] of expectedRelations) {
    if (
      !entity.relations?.some(r => r.type === type && r.targetRef === targetRef)
    ) {
      return false;
    }
  }

  const developerResponse = await fetch(
    `${backendUrl}/api/catalog/entities/by-name/user/default/developer`,
    { headers: { authorization: `Bearer ${guest.backstageIdentity.token}` } },
  );
  if (!developerResponse.ok) return false;
  const developer = await developerResponse.json();
  if (
    !developer.relations?.some(
      relation =>
        relation.type === 'memberOf' &&
        relation.targetRef === 'group:default/chaski-development',
    )
  ) {
    return false;
  }

  const entitiesResponse = await fetch(`${backendUrl}/api/catalog/entities`, {
    headers: { authorization: `Bearer ${guest.backstageIdentity.token}` },
  });
  if (!entitiesResponse.ok) return false;
  const entities = await entitiesResponse.json();
  const entityRefs = new Set(
    entities.map(
      entity =>
        `${entity.kind.toLowerCase()}:${
          entity.metadata.namespace ?? 'default'
        }/${entity.metadata.name}`,
    ),
  );
  const expectedRefs = [
    'system:default/chaski-demo',
    'group:default/chaski-development',
    'group:default/chaski-operations',
    'group:default/chaski-approvers',
    'group:default/chaski-viewers',
    'user:development/guest',
    'user:default/developer',
    'user:default/operator',
    'user:default/approver',
    'user:default/viewer',
    'component:default/chaski-portal',
    'api:default/chaski-status-api',
    'resource:default/chaski-postgres',
  ];
  if (!expectedRefs.every(ref => entityRefs.has(ref))) return false;

  const response = await fetch(`${backendUrl}/api/permission/authorize`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${guest.backstageIdentity.token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      items: [
        {
          id: 'chaski-smoke-read-check',
          permission: {
            type: 'basic',
            name: 'catalog.entity.read',
            attributes: { action: 'read' },
          },
        },
        {
          id: 'chaski-smoke-create-check',
          permission: {
            type: 'basic',
            name: 'catalog.entity.create',
            attributes: { action: 'create' },
          },
        },
      ],
    }),
  });
  if (!response.ok) return false;
  const body = await response.json();
  return (
    body.items?.[0]?.result === 'ALLOW' && body.items?.[1]?.result === 'DENY'
  );
});

if (failures) {
  console.error(`Smoke test: ${failures} comprobación(es) fallaron.`);
  process.exitCode = 1;
} else {
  console.log('Smoke test completado.');
}
