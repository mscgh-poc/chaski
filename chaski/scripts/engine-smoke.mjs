import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { withLocalIdentity } from './local-identity.mjs';
import { demoTarget } from './common.mjs';

// --name=chaski-demo-x selects another registered demo (default: chaski-demo-items-free).
const target = demoTarget();
await withLocalIdentity('developer', async (token, { page }) => {
  const headers = { authorization: `Bearer ${token}` };
  const base = `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;
  const repositories = await fetch(`${base}/repositories`, { headers });
  assert.equal(repositories.status, 200);
  const repo = (await repositories.json()).items.find(
    r => r.name === target.name,
  );
  assert(repo, 'Publicación demo ausente');
  const protection = await fetch(`${base}/repositories/${repo.id}/protection`, {
    headers,
  });
  assert.equal(protection.status, 200);
  assert.equal((await protection.json()).status, 'VERIFIED');
  let overview;
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await fetch(`${base}/engine`, { headers });
    assert.equal(response.status, 200);
    overview = await response.json();
    if (
      overview.jobs.some(
        j => j.repository_id === repo.id && j.state === 'SUCCEEDED',
      )
    )
      break;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert(
    overview.jobs.some(
      j => j.repository_id === repo.id && j.state === 'SUCCEEDED',
    ),
    'No hay job de contrato terminado',
  );
  assert(overview.jobs.every(j => !Object.hasOwn(j, 'lease_token')));
  await page.goto(`http://localhost:${process.env.CHASKI_FRONTEND_PORT}`);
  await page
    .getByRole('heading', { name: 'Eventos y trabajos', exact: true })
    .waitFor();
  await page
    .getByRole('button', {
      name: `Consultar protección de ${target.name}`,
      exact: true,
    })
    .click();
  await page.getByText('VERIFIED', { exact: true }).waitFor();
  await fs.mkdir('chaski/evidence/dev-sessions/H05-real', { recursive: true });
  await fs.writeFile(
    'chaski/evidence/dev-sessions/H05-real/engine.json',
    JSON.stringify(overview, null, 2),
  );
  console.log(
    'Motor real: PR detectado, contrato terminado, protección y actividad visibles en portal.',
  );
});
await withLocalIdentity('viewer', async token => {
  const response = await fetch(
    `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski/engine`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.jobs.length, 0);
  assert.equal(result.events.length, 0);
  console.log('Viewer sin alcance: no accede a jobs/eventos ajenos.');
});
