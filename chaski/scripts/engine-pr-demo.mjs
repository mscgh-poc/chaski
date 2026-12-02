import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { demoTarget, loadEnvFile, readEnvFile } from './common.mjs';
import { withLocalIdentity } from './local-identity.mjs';

// H05: real PR lifecycle on an authorized public demo, observed by the engine.
// Usage: node chaski/scripts/engine-pr-demo.mjs <open|push|close|status> --name=... --evidence=...
// Writes only the branch `chaski/engine-probe` and its PR; never merges.
const action = process.argv[2];
assert(
  ['open', 'push', 'close', 'status'].includes(action),
  'Acción: open | push | close | status',
);
const env = readEnvFile();
loadEnvFile({ required: true });
const target = demoTarget(process.argv.slice(3));
const publication = JSON.parse(
  await fs.readFile(path.join(target.evidenceDir, 'publication.json'), 'utf8'),
);
assert.equal(publication.name, target.name);
const base = `https://api.github.com/repos/mscgh-poc/${encodeURIComponent(target.name)}`;
const branch = 'chaski/engine-probe';

// Only API paths built in this script (repo-relative, no traversal) are requested.
const ROUTE = /^(?:\/[A-Za-z0-9._%-]+)*(?:\?[A-Za-z0-9=&%._:-]*)?$/;
async function call(method, route, body, missing = false) {
  if (!ROUTE.test(route) || route.includes('..')) throw new Error('Ruta de API no permitida.');
  const response = await fetch(new URL(`${base}${route}`), {
    method,
    headers: {
      authorization: `Bearer ${env.APP_CONFIG_chaski_github_token}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (missing && response.status === 404) return undefined;
  assert(response.ok, `GitHub HTTP ${response.status}; respuesta no registrada.`);
  return response.json();
}

// Declared demo variants for H06 (pushed only to the probe branch, never merged).
const NEGATIVE_TEST = 'test/zz-chaski-negative.test.ts';
const variant =
  process.argv.find(a => a.startsWith('--variant='))?.slice(10) ?? 'healthy';
assert(
  ['healthy', 'failing-test'].includes(variant),
  '--variant=healthy|failing-test',
);

async function commitOn(parentSha, content, message, extra = []) {
  const parent = await call('GET', `/git/commits/${parentSha}`);
  const tree = await call('POST', '/git/trees', {
    base_tree: parent.tree.sha,
    tree: [
      { path: 'chaski-engine-probe.md', mode: '100644', type: 'blob', content },
      ...extra,
    ],
  });
  return call('POST', '/git/commits', {
    message,
    tree: tree.sha,
    parents: [parentSha],
  });
}

async function findPr() {
  const pulls = await call(
    'GET',
    `/pulls?state=all&head=${encodeURIComponent(`mscgh-poc:${branch}`)}&per_page=100`,
  );
  return pulls[0];
}

const log = { action, checkedAt: new Date().toISOString(), repository: publication.remoteUrl };
if (action !== 'status') {
  const repo = await call('GET', '');
  assert.equal(repo.private, false, 'Solo demos públicas autorizadas.');
  assert.equal(repo.description, `Chaski bootstrap ${publication.id}`);
  const stamp = new Date().toISOString();
  if (action === 'open') {
    let ref = await call('GET', `/git/ref/heads/${branch}`, undefined, true);
    if (!ref) {
      const commit = await commitOn(
        publication.commitSha,
        `# Sonda del motor Chaski\n\nPR de prueba H05 (${stamp}). No fusionar.\n`,
        'docs: Chaski engine probe',
      );
      ref = await call('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: commit.sha });
    }
    const existing = await findPr();
    if (existing?.state === 'closed' && !existing.merged_at)
      await call('PATCH', `/pulls/${existing.number}`, { state: 'open' });
    const pr =
      (existing && (await call('GET', `/pulls/${existing.number}`))) ??
      (await call('POST', '/pulls', {
        title: '[Chaski] Sonda del motor de eventos (H05)',
        body: 'PR real para verificar detección por el poller local. No evalúa calidad. No fusionar.',
        head: branch,
        base: repo.default_branch,
        draft: true,
      }));
    Object.assign(log, { number: pr.number, url: pr.html_url, headSha: pr.head.sha, state: pr.state });
  } else if (action === 'push') {
    const ref = await call('GET', `/git/ref/heads/${branch}`);
    const present = await call(
      'GET',
      `/contents/${NEGATIVE_TEST}?ref=${ref.object.sha}`,
      undefined,
      true,
    );
    let extra = [];
    if (variant === 'failing-test')
      extra = [
        {
          path: NEGATIVE_TEST,
          mode: '100644',
          type: 'blob',
          content:
            "import { it, expect } from 'vitest';\n\n// Demo negativa Chaski H06: falla a propósito para comprobar el gate. No fusionar.\nit('demo negativa: debe fallar', () => {\n  expect(1 + 1).toBe(3);\n});\n",
        },
      ];
    else if (present)
      extra = [{ path: NEGATIVE_TEST, mode: '100644', type: 'blob', sha: null }];
    const commit = await commitOn(
      ref.object.sha,
      `# Sonda del motor Chaski\n\nNuevo SHA para pr.synchronized (${stamp}, variante ${variant}). No fusionar.\n`,
      variant === 'failing-test'
        ? 'test: Chaski negative demo (must fail)'
        : 'docs: update Chaski engine probe',
      extra,
    );
    // Fast-forward only: no force push.
    await call('PATCH', `/git/refs/heads/${branch}`, { sha: commit.sha, force: false });
    Object.assign(log, { variant, previousSha: ref.object.sha, headSha: commit.sha });
  } else {
    const pr = await findPr();
    assert(pr, 'No existe PR de sonda.');
    const closed = await call('PATCH', `/pulls/${pr.number}`, { state: 'closed' });
    Object.assign(log, { number: pr.number, state: closed.state, merged: closed.merged_at !== null });
  }
} else {
  await withLocalIdentity('developer', async token => {
    const response = await fetch(
      `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski/engine`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    assert.equal(response.status, 200);
    const engine = await response.json();
    const mine = e => e.repository_id === publication.id;
    Object.assign(log, {
      cursor: engine.cursors.filter(mine).map(c => ({ status: c.status, lastError: c.last_error, highWater: c.high_water })),
      events: engine.events.filter(mine).map(e => ({ type: e.type, sha: e.payload.subjectSha, number: e.payload.number, correlationId: e.correlation_id })),
      jobs: engine.jobs.filter(mine).map(j => ({ type: j.type, state: j.state, sha: j.head_sha, attempts: j.attempts, result: j.result?.reason })),
      deliveries: engine.deliveries.map(d => d.state),
    });
  });
}
await fs.appendFile(
  path.join(target.evidenceDir, 'engine-pr.jsonl'),
  `${JSON.stringify(log)}\n`,
);
console.log(JSON.stringify(log, null, 2));
