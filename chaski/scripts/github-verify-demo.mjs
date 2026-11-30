import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readEnvFile, rootDir } from './common.mjs';

// Keep the credential in this process only, never in downloaded sources or child environments.
const env = readEnvFile();
const token = env.APP_CONFIG_chaski_github_token;
const publication = JSON.parse(await fs.readFile(path.join(rootDir, 'chaski/evidence/dev-sessions/H04-real/publication.json'), 'utf8'));
assert.equal(publication.owner, 'mscgh-poc');
assert.equal(publication.name, 'chaski-demo-items-h04');
const base = 'https://api.github.com/repos/mscgh-poc/chaski-demo-items-h04';
async function get(url) {
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' }, redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert(response.ok, `GitHub HTTP ${response.status}`);
  return response.json();
}
const repo = await get(base);
assert.equal(repo.private, true);
const head = await get(`${base}/git/ref/heads/${repo.default_branch}`);
assert.equal(head.object.sha, publication.commitSha);
const tree = await get(`${base}/git/trees/${publication.commitSha}?recursive=1`);
assert.equal(tree.truncated, false);
const destination = path.join(rootDir, 'chaski/runtime/published-h04');
for (const entry of tree.tree) {
  if (entry.type === 'tree') continue;
  assert(entry.mode === '100644' && entry.type === 'blob');
  assert(!entry.path.includes('..') && !entry.path.includes('\\') && !entry.path.startsWith('/'));
  const blob = await get(`${base}/git/blobs/${entry.sha}`);
  const target = path.join(destination, entry.path);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, Buffer.from(blob.content, 'base64'));
}
console.log(`Verificado repo privado, SHA ${publication.commitSha}; fuentes descargadas en chaski/runtime/published-h04.`);
