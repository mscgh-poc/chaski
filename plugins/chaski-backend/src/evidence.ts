import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const hash = (data: Buffer | string) =>
  createHash('sha256').update(data).digest('hex');
export type EvidenceManifest = {
  version: 1;
  id: string;
  runId: string;
  commitSha: string;
  origin: 'REAL_LOCAL' | 'REAL_GITHUB' | 'FIXTURE_TEST' | 'SIMULATED';
  createdAt: string;
  files: { name: string; size: number; sha256: string }[];
};
const validId = (value: string) => /^[a-f0-9-]{36}$/.test(value);
/** Immutable-by-API directory publication. Caller must persist manifestHash separately. */
export async function sealEvidence(
  root: string,
  subject: {
    runId: string;
    commitSha: string;
    origin: EvidenceManifest['origin'];
  },
  files: Record<string, Buffer>,
) {
  if (!validId(subject.runId) || !/^[a-f0-9]{40}$/.test(subject.commitSha))
    throw new Error('Invalid evidence subject');
  const names = Object.keys(files).sort();
  if (
    !names.length ||
    names.length > 100 ||
    names.some(
      name =>
        !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(name) ||
        name === 'manifest.json' ||
        name.startsWith('.env'),
    )
  )
    throw new Error('Invalid evidence filename');
  if (names.some(name => files[name].length > 10 * 1024 * 1024))
    throw new Error('Evidence file too large');
  await fs.mkdir(root, { recursive: true });
  const id = randomUUID();
  const staging = await fs.mkdtemp(path.join(root, '.pending-'));
  const manifest: EvidenceManifest = {
    version: 1,
    id,
    ...subject,
    createdAt: new Date().toISOString(),
    files: names.map(name => ({
      name,
      size: files[name].length,
      sha256: hash(files[name]),
    })),
  };
  for (const name of names)
    await fs.writeFile(path.join(staging, name), files[name], { flag: 'wx' });
  const bytes = JSON.stringify(manifest, null, 2);
  await fs.writeFile(path.join(staging, 'manifest.json'), bytes, {
    flag: 'wx',
  });
  await fs.rename(staging, path.join(root, id));
  return { id, manifestHash: hash(bytes), manifest };
}
export async function verifyEvidence(
  root: string,
  id: string,
  expectedHash: string,
) {
  if (!validId(id) || !/^[a-f0-9]{64}$/.test(expectedHash))
    throw new Error('Invalid evidence identity');
  const directory = path.join(root, id);
  if ((await fs.lstat(directory)).isSymbolicLink())
    throw new Error('Unsafe evidence directory');
  const read = async (name: string) => {
    const file = path.join(directory, name);
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 10 * 1024 * 1024)
      throw new Error('Unsafe evidence file');
    return fs.readFile(file);
  };
  const bytes = await read('manifest.json');
  if (hash(bytes) !== expectedHash)
    throw new Error('Manifest integrity failure');
  const manifest = JSON.parse(bytes.toString('utf8')) as EvidenceManifest;
  if (
    manifest.id !== id ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.files)
  )
    throw new Error('Invalid manifest');
  for (const file of manifest.files) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(file.name))
      throw new Error('Unsafe evidence path');
    const data = await read(file.name);
    if (data.length !== file.size || hash(data) !== file.sha256)
      throw new Error('File integrity failure');
  }
  return manifest;
}
