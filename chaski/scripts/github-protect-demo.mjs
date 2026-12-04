import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { demoTarget, readEnvFile } from './common.mjs';

// Real, narrowly scoped administration of the public Free Tier demo only.
const env = readEnvFile();
const target = demoTarget();
const requireGate = process.argv.includes('--require-quality-gate');
const gateContext = 'chaski/quality-gate';
const evidence = target.evidenceDir;
const operation = JSON.parse(
  await fs.readFile(path.join(evidence, 'publication.json'), 'utf8'),
);
assert.equal(operation.owner, 'mscgh-poc');
assert.equal(operation.name, target.name);
assert.equal(operation.visibility, 'public');
const base = `https://api.github.com/repos/${operation.owner}/${operation.name}`;
async function call(method, url, body) {
  const response = await fetch(url, {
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
  return {
    status: response.status,
    data: response.ok ? await response.json() : undefined,
  };
}

let result = {
  status: 'PENDING',
  qualityGate: 'NOT_REQUIRED',
  checkedAt: new Date().toISOString(),
};
try {
  const repo = await call('GET', base);
  assert.equal(repo.status, 200, 'No se pudo consultar el repo demo.');
  assert.equal(
    repo.data.private,
    false,
    'Solo se protege la demo pública autorizada.',
  );
  assert.equal(repo.data.description, `Chaski bootstrap ${operation.id}`);
  const url = `${base}/branches/${encodeURIComponent(
    repo.data.default_branch,
  )}/protection`;
  let protection = await call('GET', url);
  if (protection.status === 404) {
    // Do not weaken existing protections. Only establish a missing rule.
    const write = await call('PUT', url, {
      required_status_checks: requireGate
        ? { strict: true, checks: [{ context: gateContext }] }
        : null,
      enforce_admins: true,
      required_pull_request_reviews: {
        required_approving_review_count: 1,
        dismiss_stale_reviews: true,
      },
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
    });
    protection = write.status === 200 ? await call('GET', url) : write;
  }
  const p = protection.data;
  const requiredContexts = p?.required_status_checks?.contexts ?? [];
  const gateRequired = requiredContexts.includes(gateContext);
  const verified =
    protection.status === 200 &&
    p.required_pull_request_reviews?.required_approving_review_count >= 1 &&
    p.required_pull_request_reviews?.dismiss_stale_reviews === true &&
    p.enforce_admins?.enabled === true &&
    p.allow_force_pushes?.enabled === false &&
    p.allow_deletions?.enabled === false &&
    (!requireGate || gateRequired);
  result = {
    ...result,
    status: verified
      ? 'VERIFIED'
      : [401, 403].includes(protection.status)
      ? 'UNAVAILABLE'
      : 'PENDING',
    httpStatus: protection.status,
    repository: operation.remoteUrl,
    branch: repo.data.default_branch,
    requiredApprovals:
      p?.required_pull_request_reviews?.required_approving_review_count ?? null,
    requiredContexts,
    qualityGate: gateRequired ? 'REQUIRED' : 'NOT_REQUIRED',
    reason: verified
      ? 'Revisión humana y restricciones verificadas por GET.'
      : 'Protección no verificada. Revisar permisos o regla existente; no se debilita automáticamente.',
  };
} catch {
  result.reason =
    'Comprobación interrumpida o alcance inválido; no se afirma protección.';
}
await fs.writeFile(
  path.join(evidence, 'protection.json'),
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
if (result.status !== 'VERIFIED') process.exitCode = 1;
