import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const hash = data => createHash('sha256').update(data).digest('hex');
// Independent verifier: no server, database, extraction or credentials required.
export function verifyArchive(bytes, receipt) {
  assert.equal(hash(bytes), receipt.zipHash, 'ZIP hash mismatch');
  const files = new Map();
  let offset = 0;
  while (
    offset + 30 <= bytes.length &&
    bytes.readUInt32LE(offset) === 0x04034b50
  ) {
    assert.equal(
      bytes.readUInt16LE(offset + 8),
      0,
      'Only STORE ZIP is supported',
    );
    const size = bytes.readUInt32LE(offset + 18);
    assert.equal(size, bytes.readUInt32LE(offset + 22));
    const length = bytes.readUInt16LE(offset + 26);
    const extra = bytes.readUInt16LE(offset + 28);
    const name = bytes
      .subarray(offset + 30, offset + 30 + length)
      .toString('utf8');
    assert(
      /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(name) && !files.has(name),
      'Unsafe/duplicate ZIP name',
    );
    const start = offset + 30 + length + extra;
    assert(start + size <= bytes.length);
    files.set(name, bytes.subarray(start, start + size));
    offset = start + size;
  }
  assert.equal(
    hash(files.get('manifest.json')),
    receipt.manifestHash,
    'Manifest hash mismatch',
  );
  const manifest = JSON.parse(files.get('manifest.json').toString('utf8'));
  assert.equal(files.size, manifest.files.length + 1, 'Unexpected ZIP entries');
  for (const entry of manifest.files) {
    const file = files.get(entry.name);
    assert(file, 'Missing evidence file');
    assert.equal(file.length, entry.size);
    assert.equal(hash(file), entry.sha256, 'Evidence hash mismatch');
  }
  return { origin: manifest.origin, runId: manifest.runId, files: files.size };
}
export function verifyAudit(snapshot) {
  let previous = '0'.repeat(64);
  let sequence = 0;
  for (const row of snapshot.records) {
    assert.equal(row.sequence, ++sequence);
    assert.equal(row.previous_hash, previous);
    assert.equal(hash(previous + row.record), row.record_hash);
    assert.equal(JSON.parse(row.record).sequence, sequence);
    previous = row.record_hash;
  }
  assert.equal(snapshot.head.sequence, sequence);
  assert.equal(snapshot.head.hash, previous);
  return { records: sequence, head: previous };
}
if (
  process.argv[1] &&
  new URL(import.meta.url).pathname.replace(/^\//, '').toLowerCase() ===
    process.argv[1].replaceAll('\\', '/').toLowerCase()
) {
  try {
    const [mode, file, receiptFile] = process.argv.slice(2);
    if (mode === 'zip')
      console.log(
        JSON.stringify(
          verifyArchive(
            await fs.readFile(file),
            JSON.parse(await fs.readFile(receiptFile, 'utf8')),
          ),
        ),
      );
    else if (mode === 'audit')
      console.log(
        JSON.stringify(
          verifyAudit(JSON.parse(await fs.readFile(file, 'utf8'))),
        ),
      );
    else
      throw new Error(
        'Uso: node chaski/scripts/verify-evidence.mjs zip bundle.zip recibo.json | audit auditoria.json',
      );
  } catch (error) {
    console.error(`Verificación fallida: ${error.message}`);
    process.exitCode = 1;
  }
}
