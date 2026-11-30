import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { readEnvFile } from './common.mjs';

// Exercises the backend's own credential against the authorized public sandbox.
const env = readEnvFile();
const publication = JSON.parse(
  await fs.readFile(
    'chaski/evidence/dev-sessions/H04-free/publication.json',
    'utf8',
  ),
);
assert.equal(publication.owner, 'mscgh-poc');
assert.equal(publication.name, 'chaski-demo-items-free');
const base = 'https://api.github.com/repos/mscgh-poc/chaski-demo-items-free';
async function call(method, route, body, missing = false) {
  const response = await fetch(`${base}${route}`, {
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
  assert(
    response.ok,
    `GitHub HTTP ${response.status}; no se registran secretos ni respuestas completas.`,
  );
  return response.json();
}
const repo = await call('GET', '');
assert.equal(repo.private, false);
assert.equal(repo.description, `Chaski bootstrap ${publication.id}`);
const branch = 'chaski/capability-probe';
let ref = await call('GET', `/git/ref/heads/${branch}`, undefined, true);
if (!ref) {
  const parent = await call('GET', `/git/commits/${publication.commitSha}`);
  const tree = await call('POST', '/git/trees', {
    base_tree: parent.tree.sha,
    tree: [
      {
        path: 'chaski-permission-probe.md',
        mode: '100644',
        type: 'blob',
        content:
          '# Comprobación de permisos Chaski\n\nEsta rama verifica creación de PR y commit statuses con la credencial del backend.\nNo evalúa calidad ni debe fusionarse como parte de la prueba.\n',
      },
    ],
  });
  const commit = await call('POST', '/git/commits', {
    message: 'docs: verify Chaski GitHub permissions',
    tree: tree.sha,
    parents: [publication.commitSha],
  });
  ref = await call('POST', '/git/refs', {
    ref: `refs/heads/${branch}`,
    sha: commit.sha,
  });
}
const pulls = await call(
  'GET',
  `/pulls?state=all&head=${encodeURIComponent(
    `mscgh-poc:${branch}`,
  )}&base=${encodeURIComponent(repo.default_branch)}&per_page=100`,
);
const pr =
  pulls[0] ??
  (await call('POST', '/pulls', {
    title: '[Chaski] Verificar permisos de publicación y PR',
    body: 'Comprobación real del token del backend. El estado chaski/capability-probe solo verifica permisos, no calidad. No fusionar esta prueba.',
    head: branch,
    base: repo.default_branch,
    draft: true,
  }));
assert.equal(pr.head.sha, ref.object.sha);
await call('POST', `/statuses/${ref.object.sha}`, {
  context: 'chaski/capability-probe',
  state: 'success',
  description: 'Permiso Commit statuses verificado; no evalúa calidad.',
});
const statuses = await call(
  'GET',
  `/commits/${ref.object.sha}/statuses?per_page=100`,
);
assert(
  statuses.some(
    s => s.context === 'chaski/capability-probe' && s.state === 'success',
  ),
);
const result = {
  checkedAt: new Date().toISOString(),
  repository: publication.remoteUrl,
  pullRequest: pr.html_url,
  number: pr.number,
  headSha: ref.object.sha,
  pullRequests: 'VERIFIED',
  commitStatuses: 'VERIFIED',
  qualityGate: 'PENDING_H06',
  merged: pr.merged_at !== null,
};
await fs.writeFile(
  'chaski/evidence/dev-sessions/H04-free/capabilities.json',
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
