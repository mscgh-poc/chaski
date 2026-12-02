import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { withLocalIdentity } from './local-identity.mjs';

let delivery;
const report = { origin: 'SIMULATED', realDeployment: false, realDast: false, checks: [] };
const base = () => `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;
function client(token) {
  return async (route, body, status = 200, key) => {
    const response = await fetch(`${base()}${route}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.equal(response.status, status, route);
    return response.json();
  };
}
await withLocalIdentity('operator', async (token, { page }) => {
  const call = client(token);
  const sources = (await call('/simulations')).items;
  const source = sources.find(r => r.decision === 'PASS' && !r.purged_at);
  assert(source, 'Falta un escenario PASS SIMULATED');
  const key = `delivery-${randomUUID()}`;
  delivery = await call('/delivery-demos', { sourceRunId: source.id }, 200, key);
  assert.equal((await call('/delivery-demos', { sourceRunId: source.id }, 200, key)).id, delivery.id);
  const act = async action => { delivery = await call(`/delivery-demos/${delivery.id}/actions`, { action, revision: delivery.revision }); };
  await act('reconcile'); await act('healthy');
  await call(`/delivery-demos/${delivery.id}/actions`, { action: 'qa', revision: delivery.revision }, 409);
  await act('dast-pass'); await act('qa'); assert.equal(delivery.dast, 'NOT_EXECUTED');
  await act('healthy'); await act('dast-pass'); await act('request-production');
  await call(`/delivery-demos/${delivery.id}/actions`, { action: 'approve', revision: delivery.revision, subjectDigest: delivery.subject_digest }, 403);
  assert.equal(delivery.deploymentAllowed, false);
  assert.equal((await call('/fix/proposals', { provider: 'fixture' })).origin, 'SIMULATED');
  assert.equal((await call('/operations/validate-manifests', { manifests: [{ kind: 'Pod', metadata: { namespace: 'default' }, spec: {} }] })).decision, 'FAIL');
  const repos = (await call('/repositories')).items;
  const planKey = `maintenance-${randomUUID()}`;
  const input = { repositoryIds: repos.slice(0, 2).map(r => r.id), image: `node@sha256:${'a'.repeat(64)}` };
  const plan = await call('/operations/campaign-plans', input, 200, planKey);
  assert.equal(plan.executionAvailable, false);
  assert.equal((await call('/operations/campaign-plans', input, 200, planKey)).id, plan.id);
  await page.getByRole('heading', { name: 'Entregas y recuperación · SIMULATED', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Chaski Fix y revisión de manifiestos', exact: true }).waitFor();
  report.checks.push('OIDC operator', 'idempotency', 'DAST missing blocks QA', 'target change invalidates DAST', 'approval role enforced', 'fixture labeled', 'unsafe manifest rejected', 'two-repository plan replay', 'UI panels');
});
await withLocalIdentity('approver', async token => {
  const approved = await client(token)(`/delivery-demos/${delivery.id}/actions`, { action: 'approve', revision: delivery.revision, subjectDigest: delivery.subject_digest });
  assert.equal(approved.environment, 'prod-local'); assert.equal(approved.origin, 'SIMULATED'); assert.equal(approved.deploymentAllowed, false);
  report.checks.push('different identity approval bound to subject');
});
await withLocalIdentity('viewer', async token => {
  await client(token)('/fix/proposals', { provider: 'fixture' }, 403);
  await client(token)('/operations/validate-manifests', { manifests: [] }, 403);
  report.checks.push('viewer writes denied');
});
await fs.mkdir('chaski/evidence/dev-sessions/H07-H11', { recursive: true });
await fs.writeFile('chaski/evidence/dev-sessions/H07-H11/checks.json', JSON.stringify(report, null, 2));
console.log('Demo H08/H09, propuesta fixture H10, controles/plan H11: comprobados con OIDC y PostgreSQL. Sin deploy ni scan real.');
