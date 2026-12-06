import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { rootDir } from './common.mjs';
import { verifyArchive } from './verify-evidence.mjs';

const SECRET_PATTERN =
  /(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|POSTGRES_PASSWORD=[^\r\n]+|AUTH_OIDC_CLIENT_SECRET=[^\r\n]+)/;

const sha256 = data => createHash('sha256').update(data).digest('hex');

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipFiles(files) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const name of Object.keys(files).sort()) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(name)) {
      throw new Error(`Unsafe ZIP entry name: ${name}`);
    }
    const filename = Buffer.from(name, 'utf8');
    const data = files[name];
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x800, 6);
    header.writeUInt16LE(33, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(filename.length, 26);

    const index = Buffer.alloc(46);
    index.writeUInt32LE(0x02014b50, 0);
    index.writeUInt16LE(20, 4);
    index.writeUInt16LE(20, 6);
    index.writeUInt16LE(0x800, 8);
    index.writeUInt16LE(33, 14);
    index.writeUInt32LE(crc, 16);
    index.writeUInt32LE(data.length, 20);
    index.writeUInt32LE(data.length, 24);
    index.writeUInt16LE(filename.length, 28);
    index.writeUInt32LE(offset, 42);

    local.push(header, filename, data);
    central.push(index, filename);
    offset += header.length + filename.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

const INCLUDED_FILES = [
  ['README.md', 'README.md'],
  ['AGENTS.md', 'AGENTS.md'],
  ['ESTADO.md', 'prompts/estado/ESTADO.md'],
  ['SESIONES.md', 'prompts/estado/SESIONES.md'],
  ['DECISIONES.md', 'prompts/estado/DECISIONES.md'],
  ['BLOQUEOS.md', 'prompts/estado/BLOQUEOS.md'],
  ['RESUMEN_H07_H11.md', 'bloqueante/RESUMEN_H07_H11.md'],
  ['doc-arranque-local.md', 'chaski/docs/arranque-local.md'],
  ['doc-docker-local.md', 'chaski/docs/docker-local.md'],
  ['doc-identidad-y-plantillas.md', 'chaski/docs/identidad-y-plantillas.md'],
  ['doc-publicacion-github.md', 'chaski/docs/publicacion-github.md'],
  ['doc-eventos-y-jobs.md', 'chaski/docs/eventos-y-jobs.md'],
  ['doc-runner.md', 'chaski/docs/runner.md'],
  ['doc-calidad.md', 'chaski/docs/calidad.md'],
  ['doc-evidencias.md', 'chaski/docs/evidencias.md'],
  ['doc-kubernetes-local.md', 'chaski/docs/kubernetes-local.md'],
  ['doc-fix-operaciones.md', 'chaski/docs/fix-operaciones.md'],
  ['doc-entregas-demo.md', 'chaski/docs/entregas-demo.md'],
  ['doc-entrega-final.md', 'chaski/docs/entrega-final.md'],
  ['ev-H14-verify.json', 'chaski/evidence/dev-sessions/H14-verify/report.json'],
  ['ev-H14-t27.json', 'chaski/evidence/dev-sessions/H14-t27/report.json'],
  ['ev-H14-benchmark.json', 'chaski/evidence/dev-sessions/H14-benchmark/as-is-to-be.json'],
  ['ev-H10-H13-live.json', 'chaski/evidence/dev-sessions/H10-H13-live/checks.json'],
  ['ev-H12-apiops.json', 'chaski/evidence/dev-sessions/H12.2/checks.json'],
  ['ev-H06-cierre-pub.json', 'chaski/evidence/dev-sessions/H06-H07-cierre/publication.json'],
  ['ev-H06-cierre-prot.json', 'chaski/evidence/dev-sessions/H06-H07-cierre/protection.json'],
];

export async function buildAcademicPackage() {
  const payloadFiles = {};
  const manifestEntries = [];

  for (const [entryName, relPath] of INCLUDED_FILES) {
    const absPath = path.join(rootDir, relPath);
    let data;
    try {
      data = await fs.readFile(absPath);
    } catch {
      continue;
    }
    const text = data.toString('utf8');
    assert(!SECRET_PATTERN.test(text), `Secret pattern detected in ${relPath}; aborting package.`);
    payloadFiles[entryName] = data;
    manifestEntries.push({
      name: entryName,
      sourcePath: relPath,
      size: data.length,
      sha256: sha256(data),
    });
  }

  const runId = `academic-delivery-${new Date().toISOString().slice(0, 10)}`;
  const manifest = {
    schema: 'chaski-academic-package-v1',
    origin: 'REAL_LOCAL_AND_LABELED_SIMULATED',
    runId,
    generatedAt: new Date().toISOString(),
    exclusions: ['.env', 'chaski/runtime/secrets', 'node_modules', '.yarn', 'dist', 'docker-volumes'],
    files: manifestEntries,
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');
  const manifestHash = sha256(manifestBytes);

  const zipBytes = zipFiles({
    ...payloadFiles,
    'manifest.json': manifestBytes,
  });
  const zipHash = sha256(zipBytes);
  const receipt = {
    origin: manifest.origin,
    runId,
    generatedAt: manifest.generatedAt,
    manifestHash,
    zipHash,
    manifest,
  };

  const verified = verifyArchive(zipBytes, receipt);
  const outDir = path.join(rootDir, 'chaski/evidence/final');
  await fs.mkdir(outDir, { recursive: true });
  const zipFile = path.join(outDir, 'chaski-entrega-academica.zip');
  const receiptFile = path.join(outDir, 'chaski-entrega-academica-receipt.json');
  await fs.writeFile(zipFile, zipBytes);
  await fs.writeFile(receiptFile, JSON.stringify(receipt, null, 2));

  console.log(
    JSON.stringify(
      {
        zipFile: path.relative(rootDir, zipFile),
        receiptFile: path.relative(rootDir, receiptFile),
        files: verified.files,
        manifestHash,
        zipHash,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildAcademicPackage();
}
