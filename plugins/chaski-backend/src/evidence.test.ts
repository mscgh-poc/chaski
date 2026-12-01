import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { sealEvidence, verifyEvidence } from './evidence';

describe('evidence sealing and integrity', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'chaski-evidence-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });
  const subject = () => ({
    runId: randomUUID(),
    commitSha: 'a'.repeat(40),
    origin: 'FIXTURE_TEST' as const,
  });
  it('seals and detects a changed byte', async () => {
    const bundle = await sealEvidence(root, subject(), {
      'report.json': Buffer.from('{"ok":true}'),
    });
    expect(
      (await verifyEvidence(root, bundle.id, bundle.manifestHash)).id,
    ).toBe(bundle.id);
    await writeFile(path.join(root, bundle.id, 'report.json'), '{"ok":fals}');
    await expect(
      verifyEvidence(root, bundle.id, bundle.manifestHash),
    ).rejects.toThrow('integrity');
  });
  it('rejects traversal and forged manifest identity', async () => {
    await expect(
      sealEvidence(root, subject(), { '../.env': Buffer.from('no') }),
    ).rejects.toThrow('filename');
    await expect(
      verifyEvidence(root, '../../.env', 'a'.repeat(64)),
    ).rejects.toThrow('identity');
    const bundle = await sealEvidence(root, subject(), {
      'report.json': Buffer.from('{}'),
    });
    await expect(
      verifyEvidence(root, bundle.id, 'b'.repeat(64)),
    ).rejects.toThrow('integrity');
  });
});
