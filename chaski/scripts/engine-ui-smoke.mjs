import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { demoTarget } from './common.mjs';
import { withLocalIdentity } from './local-identity.mjs';

// H05.3: events/jobs view with correlationId from the real portal (OIDC + PostgreSQL).
// Usage: node chaski/scripts/engine-ui-smoke.mjs --name=chaski-demo-x --evidence=Carpeta
const target = demoTarget();
const publication = JSON.parse(
  await fs.readFile(path.join(target.evidenceDir, 'publication.json'), 'utf8'),
);
const backend = `http://localhost:${process.env.CHASKI_BACKEND_PORT ?? 7008}`;
const engineFor = async token => {
  const response = await fetch(`${backend}/api/chaski/engine`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  return response.json();
};
const result = { checkedAt: new Date().toISOString(), repository: publication.remoteUrl };

await withLocalIdentity('developer', async (token, { page }) => {
  const engine = await engineFor(token);
  const events = engine.events.filter(e => e.repository_id === publication.id);
  const jobs = engine.jobs.filter(j => j.repository_id === publication.id);
  assert(events.length > 0, 'No hay eventos reales para esta demo.');
  assert(
    engine.jobs.every(j => !('lease_token' in j)) &&
      engine.deliveries.every(d => !('lease_token' in d)),
    'La API no debe exponer tokens de lease.',
  );
  await page.getByRole('button', { name: 'Actualizar actividad' }).click();
  await page.getByText('Ver eventos').click();
  for (const e of events)
    await page
      .getByText(new RegExp(`${e.type} · PR #${e.payload.number} ·.*${e.correlation_id}`))
      .waitFor({ timeout: 15000 });
  // Contract and pipeline jobs of one event share its correlationId.
  for (const j of jobs)
    await page
      .getByText(`Correlación: ${j.correlation_id}`)
      .first()
      .waitFor({ timeout: 15000 });
  await page.screenshot({
    path: path.join(target.evidenceDir, 'portal-engine.png'),
    fullPage: true,
  });
  result.developer = {
    events: events.map(e => `${e.type}:${e.payload.subjectSha.slice(0, 12)}`),
    jobs: jobs.map(j => `${j.type}:${j.state}:${j.head_sha.slice(0, 12)}`),
    canRetry: engine.canRetry,
  };
  assert.equal(engine.canRetry, false, 'Developer no reintenta DLQ.');
});

await withLocalIdentity('viewer', async token => {
  const engine = await engineFor(token);
  assert.equal(
    engine.events.filter(e => e.repository_id === publication.id).length,
    0,
    'Viewer no debe ver eventos de repos ajenos.',
  );
  result.viewer = { events: 0, canRetry: engine.canRetry };
});

await fs.writeFile(
  path.join(target.evidenceDir, 'portal-engine.json'),
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
