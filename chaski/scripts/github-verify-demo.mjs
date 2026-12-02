import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { demoTarget, readEnvFile, rootDir } from './common.mjs';

// Keep the credential in this process only, never in downloaded sources or child environments.
const env = readEnvFile();
const target = demoTarget();
const token = env.APP_CONFIG_chaski_github_token;
const publication = JSON.parse(
  await fs.readFile(
    path.join(target.evidenceDir, 'publication.json'),
    'utf8',
  ),
);
assert.equal(publication.owner, 'mscgh-poc');
assert.equal(publication.name, target.name);
const base = `https://api.github.com/repos/mscgh-poc/${target.name}`;
async function get(url) {
  const response = await fetch(url, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert(response.ok, `GitHub HTTP ${response.status}`);
  return response.json();
}
const repo = await get(base);
assert.equal(repo.private, false);
const head = await get(`${base}/git/ref/heads/${repo.default_branch}`);
assert.equal(head.object.sha, publication.commitSha);
const tree = await get(
  `${base}/git/trees/${publication.commitSha}?recursive=1`,
);
assert.equal(tree.truncated, false);
const folder =
  target.name === 'chaski-demo-items-free' ? 'published-free' : `published-${target.name}`;
const destination = path.join(rootDir, 'chaski/runtime', folder);
for (const entry of tree.tree) {
  if (entry.type === 'tree') continue;
  assert(entry.mode === '100644' && entry.type === 'blob');
  assert(
    !entry.path.includes('..') &&
      !entry.path.includes('\\') &&
      !entry.path.startsWith('/'),
  );
  const blob = await get(`${base}/git/blobs/${entry.sha}`);
  const target = path.join(destination, entry.path);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, Buffer.from(blob.content, 'base64'));
}
console.log(
  `Verificado repo público, SHA ${publication.commitSha}; fuentes descargadas en chaski/runtime/${folder}.`,
);
