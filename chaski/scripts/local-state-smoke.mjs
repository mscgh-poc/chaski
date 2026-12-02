import assert from 'node:assert/strict';
import { withLocalIdentity } from './local-identity.mjs';

// Read-only live OIDC/API check. No token or raw runner log is printed or saved.
await withLocalIdentity('operator', async token => {
  const base = `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;
  const headers = { authorization: `Bearer ${token}` };
  for (const route of ['repositories', 'engine', 'evidence/runs']) {
    const response = await fetch(`${base}/${route}`, { headers });
    assert.equal(response.status, 200, route);
    const data = await response.json();
    const items = Array.isArray(data) ? data : data.items ?? data.jobs ?? [];
    console.log(route, JSON.stringify(items.map(item => ({
      id: item.id ?? item.job_id, name: item.name, type: item.type,
      state: item.state, sha: item.head_sha ?? item.sha, decision: item.decision,
    }))));
  }
  console.log('OIDC real y consultas autorizadas: OK');
});
