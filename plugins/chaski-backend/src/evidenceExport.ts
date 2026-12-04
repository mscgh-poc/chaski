import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Knex } from 'knex';
import { BootstrapError, BootstrapIdentity } from './bootstrap';
import { visibleSimulations, simulationEvidence } from './simulation';
import { lockRow } from './engine';
import { evaluateGate, ToolResult } from './gate';
import { GithubClient } from './publish';
import type { GithubSettings } from './github';
import { sealEvidence, verifyEvidence } from './evidence';

const sha = (value: Buffer | string) =>
  createHash('sha256').update(value).digest('hex');

const NATIVE_ARTIFACT_WHITELIST = new Set([
  'junit.xml',
  'coverage-summary.json',
  'semgrep.json',
  'semgrep.sarif',
  'trivy-fs.json',
  'trivy-fs.cdx.json',
  'trivy-fs.sarif',
  'trivy-image.json',
  'trivy-image.cdx.json',
  'trivy-image.sarif',
  'gitleaks.json',
  'gitleaks.sarif',
  'findings.source.json',
  'findings.image.json',
]);

/** Append a tamper-evident record to the shared audit chain inside an active transaction. */
export async function appendAuditRecord(
  trx: Knex,
  fields: Record<string, unknown>,
) {
  const head = await lockRow(
    trx('simulation_audit_head').where({ id: 1 }),
    trx,
  ).first();
  if (!head) return undefined;
  const sequence = Number(head.sequence) + 1;
  const record = JSON.stringify({
    sequence,
    ...fields,
    timestamp: fields.timestamp ?? Date.now(),
  });
  const recordHash = sha(head.hash + record);
  await trx('simulation_audit').insert({
    sequence,
    previous_hash: head.hash,
    record_hash: recordHash,
    record,
  });
  await trx('simulation_audit_head')
    .where({ id: 1 })
    .update({ sequence, hash: recordHash });
  return { sequence, recordHash };
}
function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
/** ZIP STORE, UTF-8, fixed timestamp; deterministic and no compression dependency. */
export function zipFiles(files: Record<string, Buffer>) {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const name of Object.keys(files).sort()) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(name))
      throw new Error('Unsafe ZIP name');
    const filename = Buffer.from(name);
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
export async function exportEvidence(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  id: string,
) {
  return db.transaction(async trx => {
    await lockRow(trx('simulation_audit_head').where({ id: 1 }), trx).first();
    const receipt = await simulationEvidence(trx, root, identity, id);
    const row = await visibleSimulations(trx, identity).where({ id }).first();
    if (row.purged_at)
      throw new BootstrapError(
        410,
        'PURGED',
        'Evidencia purgada por retención.',
      );
    const files: Record<string, Buffer> = {};
    for (const file of [
      { name: 'manifest.json', sha256: row.manifest_hash },
      ...receipt.manifest.files,
    ]) {
      const target = path.join(root, row.bundle_id, file.name);
      const stat = await fs.lstat(target);
      if (!stat.isFile() || stat.isSymbolicLink())
        throw new BootstrapError(409, 'INTEGRITY_FAILED', 'Archivo inseguro.');
      const bytes = await fs.readFile(target);
      if (sha(bytes) !== file.sha256)
        throw new BootstrapError(409, 'INTEGRITY_FAILED', 'Archivo alterado.');
      files[file.name] = bytes;
    }
    const zip = zipFiles(files);
    const zipHash = sha(zip);
    if (row.zip_hash && row.zip_hash !== zipHash)
      throw new BootstrapError(
        409,
        'INTEGRITY_FAILED',
        'ZIP diferente del registrado.',
      );
    await trx('simulation_run').where({ id }).update({ zip_hash: zipHash });
    return { zip, zipHash, manifestHash: row.manifest_hash };
  });
}

export function collectRunnerGateTools(result: any, sourceOnly = false): ToolResult[] {
  const reports: ToolResult[] = [];
  const commitSha = result?.checkout?.sha;
  if (typeof commitSha !== 'string') return reports;
  const steps = new Map(
    (result.steps ?? []).map((step: any) => [step.name, step]),
  );
  for (const [tool, stepName] of [
    ['lint', 'lint'],
    ['build', 'build'],
    ['tests', 'test'],
  ]) {
    const step: any = steps.get(stepName);
    const testCount = (result.tests?.total ?? 0) - (result.tests?.skipped ?? 0);
    const passed =
      step &&
      step.exitCode === 0 &&
      !step.timedOut &&
      (tool !== 'tests' || (testCount > 0 && result.coverage?.lines >= 80));
    const knownFailure =
      (result.classification === 'LINT_FAILED' && tool === 'lint') ||
      (result.classification === 'BUILD_FAILED' && tool === 'build') ||
      (['TESTS_FAILED', 'NO_TESTS', 'COVERAGE_INSUFFICIENT'].includes(
        result.classification,
      ) &&
        tool === 'tests');
    let state: ToolResult['state'] = 'ERROR';
    if (passed) state = 'PASS';
    else if (knownFailure) state = 'FAIL';
    reports.push({
      tool,
      sha: commitSha,
      state,
      ...(tool === 'tests'
        ? { testCount, coverage: result.coverage?.lines }
        : {}),
    });
  }
  const scans = result.scans;
  for (const tool of ['semgrep', 'trivy', 'gitleaks']) {
    const sourceTools = scans?.source?.tools ?? [];
    const imageTools = scans?.image?.tools ?? [];
    const entries =
      tool === 'trivy'
        ? [...sourceTools, ...imageTools].filter(
            (item: any) => item.tool === 'trivy',
          )
        : sourceTools.filter((item: any) => item.tool === tool);
    const phaseFindings = [scans?.source?.findings, scans?.image?.findings]
      .filter(Array.isArray)
      .flat();
    const findings = phaseFindings.filter(
      (finding: any) => finding.tool === tool,
    );
    const expected = tool === 'trivy' && !sourceOnly ? 2 : 1;
    const truncated =
      scans?.source?.findingsTruncated || scans?.image?.findingsTruncated;
    const complete =
      !truncated &&
      Array.isArray(scans?.source?.findings) &&
      (tool !== 'trivy' ||
        ((sourceOnly || Array.isArray(scans?.image?.findings)) &&
          sourceTools.filter(
            (item: any) => item.tool === 'trivy' && item.target === 'fs',
          ).length === 1 &&
          imageTools.filter(
            (item: any) => item.tool === 'trivy' && item.target === 'image',
          ).length === (sourceOnly ? 0 : 1))) &&
      entries.length === expected &&
      entries.every((item: any) => item.status === 'OK');
    reports.push({
      tool,
      sha: commitSha,
      state: complete ? 'PASS' : 'ERROR',
      ...(complete
        ? {
            findings: findings.map((finding: any) => ({
              severity: finding.severity,
            })),
          }
        : {}),
    });
  }
  const hasSbom = sourceOnly ? scans?.source?.artifacts?.['trivy-fs.cdx.json'] : result.image?.id && scans?.image?.artifacts?.['trivy-image.cdx.json'];
  reports.push({
    tool: 'sbom',
    sha: commitSha,
    state: hasSbom ? 'PASS' : 'ERROR',
  });
  return reports;
}

function runnerDecision(job: any, result: any, hashes: Record<string, string>) {
  // A failing test stops the pipeline before an image exists. Its JUnit and
  // source scanner reports still identify and explain this negative decision.
  const sourceOnly = job.state === 'FAILED' && result.classification === 'TESTS_FAILED' &&
    !result.image && !result.scans?.image &&
    result.tests?.failures + result.tests?.errors > 0;
  const subject = sourceOnly ? result.reports?.junit?.digest : result.image?.id;
  const gate = evaluateGate(job.head_sha, subject ?? '', collectRunnerGateTools(result, sourceOnly));
  const reports = {
    ...result.scans?.source?.artifacts,
    ...result.scans?.image?.artifacts,
    'junit.xml': result.reports?.junit,
    'coverage-summary.json': result.reports?.coverageSummary,
  };
  for (const name of NATIVE_ARTIFACT_WHITELIST) {
    if (sourceOnly && (name.includes('image') || (name === 'coverage-summary.json' && !result.coverage))) continue;
    if (!hashes[name] || reports[name]?.digest !== `sha256:${hashes[name]}`) {
      gate.reasons.push(`INVALID_NATIVE_REPORT:${name}`);
      gate.decision = 'ERROR';
    }
  }
  if (gate.decision === 'PASS' && (job.state !== 'SUCCEEDED' || result.classification !== 'PASSED')) {
    gate.reasons.push('INCONSISTENT_RUNNER_OUTCOME');
    gate.decision = 'ERROR';
  }
  return gate;
}

export async function evaluateAndPublishQualityGate(
  db: Knex,
  job: any,
  settings: GithubSettings,
  evidenceRoot?: string,
) {
  const result = JSON.parse(job.result);
  const evidence = await db('runner_evidence').where({ job_id: job.id }).first();
  let hashes: Record<string, string> = {};
  if (evidenceRoot && evidence && !evidence.purged_at) {
    try {
      const manifest = await verifyEvidence(evidenceRoot, evidence.bundle_id, evidence.manifest_hash);
      if (manifest.origin === 'REAL_LOCAL' && manifest.runId === job.id && manifest.commitSha === job.head_sha)
        hashes = Object.fromEntries(manifest.files.map(file => [file.name, file.sha256]));
    } catch {
      // Unverifiable evidence yields ERROR through the same decision as sealing.
    }
  }
  const gate = runnerDecision(job, result, hashes);
  let state: 'success' | 'failure' | 'error' = 'error';
  if (gate.decision === 'PASS') state = 'success';
  if (gate.decision === 'FAIL') state = 'failure';
  const payload = {
    state,
    context: 'chaski/quality-gate',
    description: `H06 real local: ${gate.decision} (${
      gate.reasons.slice(0, 3).join(', ') || 'sin hallazgos bloqueantes'
    })`.slice(0, 140),
  };
  if (!settings.enabled || !settings.token || !settings.owner || !job.name)
    return {
      ...gate,
      published: false,
      reason: 'GitHub status no configurado.',
    };
  const client = new GithubClient(settings.token);
  const pathPart = (s: string) => encodeURIComponent(s);
  const repoRoute = `/repos/${pathPart(settings.owner)}/${pathPart(job.name)}`;
  const commit = pathPart(job.head_sha);
  const statusRoute = `${repoRoute}/statuses/${commit}`;
  let latest: any;
  try {
    latest = await client.call('GET', `${repoRoute}/commits/${commit}/statuses?per_page=100`);
  } catch {
    // Status write permission remains useful even if the token cannot read history.
  }
  const latestGate = Array.isArray(latest)
    ? latest.find(status => status.context === payload.context)
    : undefined;
  const existing = latestGate?.state === payload.state &&
    latestGate.description === payload.description ? latestGate : undefined;
  if (existing && result.qualityGate?.statusId === existing.id) return result.qualityGate;
  const response = existing ?? (await client.call('POST', statusRoute, payload));
  const saved = {
    ...gate,
    published: true,
    statusId: response?.id,
    recovered: Boolean(existing),
    state: payload.state,
    context: payload.context,
  };
  await db.transaction(async trx => {
    await trx('engine_job')
      .where({ id: job.id })
      .update({ result: JSON.stringify({ ...result, qualityGate: saved }) });
    await appendAuditRecord(trx, {
      action: 'quality_gate.published',
      runId: job.id,
      repositoryId: job.repository_id,
      sha: job.head_sha,
      origin: 'REAL_LOCAL',
      decision: gate.decision,
      state: payload.state,
      context: payload.context,
      statusId: response?.id ?? null,
    });
  });
  return saved;
}
export async function sealRunnerEvidence(
  db: Knex,
  root: string,
  jobId: string,
  now = Date.now(),
) {
  const job = await db('engine_job as j')
    .join('bootstrap_operation as b', 'b.id', 'j.repository_id')
    .where('j.id', jobId)
    .select('j.*', 'b.actor_ref as repository_actor')
    .first();
  if (
    !job ||
    !['SUCCEEDED', 'FAILED', 'ERROR', 'TIMEOUT'].includes(job.state) ||
    !job.result
  )
    return;
  const existing = await db('runner_evidence').where({ job_id: jobId }).first();
  if (existing) return;
  const result = JSON.parse(job.result);
  const nativeFiles: Record<string, Buffer> = {};
  const stageDir = path.join(root, '.staging', jobId);
  const nativeArtifactNames: string[] = [];
  try {
    const stagedEntries = await fs.readdir(stageDir, { withFileTypes: true });
    for (const entry of stagedEntries.sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      if (!NATIVE_ARTIFACT_WHITELIST.has(entry.name)) continue;
      const filePath = path.join(stageDir, entry.name);
      const stat = await fs.lstat(filePath);
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      nativeFiles[entry.name] = await fs.readFile(filePath);
      nativeArtifactNames.push(entry.name);
    }
  } catch {
    // Staging directory is optional (e.g., probe-only or failed pre-artifact jobs).
  }
  const decision = runnerDecision(job, result, Object.fromEntries(
    Object.entries(nativeFiles).map(([name, bytes]) => [name, sha(bytes)]),
  ));
  const report = {
    origin: 'REAL_LOCAL',
    runId: jobId,
    repositoryId: job.repository_id,
    pullRequest: job.pull_request,
    headSha: job.head_sha,
    outcome: job.state,
    decision: decision.decision,
    reasons: decision.reasons,
    policyDigest: decision.policyDigest,
    deploymentAllowed: false,
    statusPublication: 'NOT_REQUESTED_AT_SEAL',
    runnerResult: {
      classification: result.classification,
      policy: result.policy,
      checkout: { sha: result.checkout?.sha },
      steps: (result.steps ?? []).map((step: any) => ({
        name: step.name,
        exitCode: step.exitCode,
        timedOut: Boolean(step.timedOut),
        durationMs: step.durationMs,
      })),
      tests: result.tests,
      coverage: result.coverage,
      image: { digest: result.image?.id ?? null },
      scans: Object.fromEntries(
        ['source', 'image'].map(phase => [
          phase,
          result.scans?.[phase]
            ? {
                status: result.scans[phase].status,
                findingsTruncated: Boolean(
                  result.scans[phase].findingsTruncated,
                ),
                findings: (result.scans[phase].findings ?? []).map(
                  (finding: any) => ({
                    tool: finding.tool,
                    category: finding.category,
                    ruleId: finding.ruleId,
                    severity: finding.severity,
                    location: finding.location,
                  }),
                ),
              }
            : null,
        ]),
      ),
    },
  };
  const bundleFiles: Record<string, Buffer> = {
    ...nativeFiles,
    'report.json': Buffer.from(JSON.stringify(report, null, 2)),
    'summary.txt': Buffer.from(
      `REAL_LOCAL\n${job.state} · ${decision.decision}\nSHA ${job.head_sha}\n`,
    ),
  };
  const bundle = await sealEvidence(
    root,
    { runId: jobId, commitSha: job.head_sha, origin: 'REAL_LOCAL' },
    bundleFiles,
  );
  const files: Record<string, Buffer> = {};
  for (const name of [
    'manifest.json',
    ...Object.keys(bundleFiles).sort((a, b) => a.localeCompare(b)),
  ])
    files[name] = await fs.readFile(path.join(root, bundle.id, name));
  const zip = zipFiles(files);
  const zipHash = sha(zip);
  await fs.writeFile(path.join(root, bundle.id, 'bundle.zip'), zip, {
    flag: 'wx',
  });

  const row = {
    job_id: jobId,
    actor_ref: job.repository_actor,
    repository_id: job.repository_id,
    sha: job.head_sha,
    origin: 'REAL_LOCAL',
    outcome: job.state,
    decision: decision.decision,
    bundle_id: bundle.id,
    manifest_hash: bundle.manifestHash,
    zip_hash: zipHash,
    created_at: now,
  };
  let persisted = false;
  try {
    await db.transaction(async trx => {
      const head = await lockRow(
        trx('simulation_audit_head').where({ id: 1 }),
        trx,
      ).first();
      const duplicate = await trx('runner_evidence')
        .where({ job_id: jobId })
        .first();
      if (duplicate) return;
      await trx('runner_evidence').insert(row);
      persisted = true;
      const record = JSON.stringify({
        sequence: head.sequence + 1,
        action: 'evidence.sealed',
        runId: jobId,
        actor: job.repository_actor,
        timestamp: now,
        origin: 'REAL_LOCAL',
        decision: decision.decision,
        manifestHash: bundle.manifestHash,
        zipHash,
        nativeArtifacts: nativeArtifactNames,
      });
      const recordHash = sha(head.hash + record);
      await trx('simulation_audit').insert({
        sequence: head.sequence + 1,
        previous_hash: head.hash,
        record_hash: recordHash,
        record,
      });
      await trx('simulation_audit_head')
        .where({ id: 1 })
        .update({ sequence: head.sequence + 1, hash: recordHash });
    });
    await fs.rm(stageDir, { recursive: true, force: true }).catch(() => undefined);
    if (!persisted)
      await fs.rm(path.join(root, bundle.id), { recursive: true, force: true });
  } catch (error) {
    await fs.rm(path.join(root, bundle.id), { recursive: true, force: true });
    throw error;
  }
}
export async function listRunnerEvidence(
  db: Knex,
  identity: BootstrapIdentity,
) {
  const query = db('runner_evidence as e')
    .join('bootstrap_operation as b', 'b.id', 'e.repository_id')
    .where('b.status', 'COMPLETED')
    .whereNull('e.purged_at')
    .modify(q => {
      if (
        !identity.ownershipEntityRefs.includes(
          'group:default/chaski-operations',
        )
      )
        q.where(inner =>
          inner
            .where('e.actor_ref', identity.userEntityRef)
            .orWhereIn('b.group_ref', identity.ownershipEntityRefs),
        );
    });
  return (
    await query.select('e.*').orderBy('e.created_at', 'desc').limit(30)
  ).map((row: any) => ({ ...row, deploymentAllowed: false }));
}
export async function exportRunnerEvidence(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  id: string,
) {
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
  const row = await db('runner_evidence as e')
    .join('bootstrap_operation as b', 'b.id', 'e.repository_id')
    .where('e.job_id', id)
    .where('b.status', 'COMPLETED')
    .modify(q => {
      if (
        !identity.ownershipEntityRefs.includes(
          'group:default/chaski-operations',
        )
      )
        q.where(inner =>
          inner
            .where('e.actor_ref', identity.userEntityRef)
            .orWhereIn('b.group_ref', identity.ownershipEntityRefs),
        );
    })
    .select('e.*')
    .first();
  if (!row)
    throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
  if (row.purged_at)
    throw new BootstrapError(410, 'PURGED', 'Evidencia purgada por retención.');
  let manifest;
  try {
    manifest = await verifyEvidence(root, row.bundle_id, row.manifest_hash);
  } catch {
    throw new BootstrapError(
      409,
      'INTEGRITY_FAILED',
      'La evidencia no supera la verificación de integridad.',
    );
  }
  const file = path.join(root, row.bundle_id, 'bundle.zip');
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink())
    throw new BootstrapError(409, 'INTEGRITY_FAILED', 'ZIP inseguro.');
  const zip = await fs.readFile(file);
  if (sha(zip) !== row.zip_hash)
    throw new BootstrapError(409, 'INTEGRITY_FAILED', 'ZIP alterado.');
  return {
    zip,
    zipHash: row.zip_hash,
    manifestHash: row.manifest_hash,
    manifest,
  };
}
export function requireOperator(identity: BootstrapIdentity) {
  if (!identity.ownershipEntityRefs.includes('group:default/chaski-operations'))
    throw new BootstrapError(
      403,
      'FORBIDDEN',
      'Solo el operador administra evidencias.',
    );
}
export async function auditSnapshot(db: Knex, identity: BootstrapIdentity) {
  requireOperator(identity);
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const records = await trx('simulation_audit').orderBy('sequence');
    let previous = '0'.repeat(64);
    let sequence = 0;
    for (const row of records) {
      if (
        row.sequence !== ++sequence ||
        row.previous_hash !== previous ||
        sha(previous + row.record) !== row.record_hash
      )
        throw new BootstrapError(
          409,
          'AUDIT_INTEGRITY_FAILED',
          'Cadena de auditoría inválida.',
        );
      previous = row.record_hash;
    }
    if (head.sequence !== sequence || head.hash !== previous)
      throw new BootstrapError(
        409,
        'AUDIT_INTEGRITY_FAILED',
        'Cabecera de auditoría inválida.',
      );
    return { scope: 'chaski-evidence', head, records, verified: true };
  });
}
export async function retentionPlan(
  db: Knex,
  identity: BootstrapIdentity,
  days = 30,
) {
  requireOperator(identity);
  if (!Number.isInteger(days) || days < 1 || days > 3650)
    throw new BootstrapError(
      400,
      'INVALID_RETENTION',
      'Retención entre 1 y 3650 días.',
    );
  const cutoff = Date.now() - days * 86400000;
  const simulated = await db('simulation_run')
    .whereNull('purged_at')
    .where('created_at', '<', cutoff)
    .whereNotIn('id', db('evidence_hold').select('run_id'))
    .select('id', 'bundle_id', 'created_at');
  const real = await db('runner_evidence')
    .whereNull('purged_at')
    .where('created_at', '<', cutoff)
    .whereNotIn('job_id', db('runner_evidence_hold').select('job_id'))
    .select('job_id as id', 'bundle_id', 'created_at');
  return {
    days,
    candidates: [
      ...simulated.map((row: any) => ({ ...row, origin: 'SIMULATED' })),
      ...real.map((row: any) => ({ ...row, origin: 'REAL_LOCAL' })),
    ],
    automaticDeletion: false,
  };
}
export async function holdEvidence(
  db: Knex,
  identity: BootstrapIdentity,
  id: string,
  reason: string,
) {
  requireOperator(identity);
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.length > 200
  )
    throw new BootstrapError(
      400,
      'INVALID_HOLD',
      'Referencia de protección inválida.',
    );
  return db.transaction(async trx => {
    await lockRow(trx('simulation_audit_head').where({ id: 1 }), trx).first();
    const row = await trx('simulation_run').where({ id }).first();
    if (!row || row.purged_at)
      throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no disponible.');
    await trx('evidence_hold')
      .insert({ run_id: id, reason })
      .onConflict('run_id')
      .ignore();
    return { protected: true };
  });
}
export async function holdRunnerEvidence(
  db: Knex,
  identity: BootstrapIdentity,
  id: string,
  reason: string,
) {
  requireOperator(identity);
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.length > 200
  )
    throw new BootstrapError(
      400,
      'INVALID_HOLD',
      'Referencia de protección inválida.',
    );
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const row = await trx('runner_evidence')
      .where({ job_id: id })
      .whereNull('purged_at')
      .first();
    if (!row)
      throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no disponible.');
    const existing = await trx('runner_evidence_hold')
      .where({ job_id: id })
      .first();
    if (!existing) {
      await trx('runner_evidence_hold').insert({ job_id: id, reason });
      const record = JSON.stringify({
        sequence: head.sequence + 1,
        action: 'evidence.held',
        runId: id,
        actor: identity.userEntityRef,
        timestamp: Date.now(),
        origin: 'REAL_LOCAL',
      });
      const recordHash = sha(head.hash + record);
      await trx('simulation_audit').insert({
        sequence: head.sequence + 1,
        previous_hash: head.hash,
        record_hash: recordHash,
        record,
      });
      await trx('simulation_audit_head')
        .where({ id: 1 })
        .update({ sequence: head.sequence + 1, hash: recordHash });
    }
    return { protected: true };
  });
}
export async function purgeEvidence(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  id: string,
  days: number,
) {
  requireOperator(identity);
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const plan = await retentionPlan(trx, identity, days);
    const row = await trx('simulation_run').where({ id }).first();
    if (!row)
      throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
    if (!row.purged_at && !plan.candidates.some(r => r.id === id))
      throw new BootstrapError(
        409,
        'RETENTION_PROTECTED',
        'Evidencia protegida o no vencida.',
      );
    if (!/^[a-f0-9-]{36}$/.test(row.bundle_id))
      throw new BootstrapError(409, 'UNSAFE_PATH', 'ID de bundle inválido.');
    const resolvedRoot = await fs.realpath(root);
    const directory = path.join(resolvedRoot, row.bundle_id);
    try {
      const stat = await fs.lstat(directory);
      if (
        stat.isSymbolicLink() ||
        !stat.isDirectory() ||
        (await fs.realpath(directory)) !== directory
      )
        throw new BootstrapError(409, 'UNSAFE_PATH', 'Directorio inseguro.');
      await fs.rm(directory, { recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (!row.purged_at) {
      const now = Date.now();
      const record = JSON.stringify({
        sequence: head.sequence + 1,
        action: 'evidence.purged',
        runId: id,
        actor: identity.userEntityRef,
        timestamp: now,
        origin: 'SIMULATED',
      });
      const hash = sha(head.hash + record);
      await trx('simulation_audit').insert({
        sequence: head.sequence + 1,
        previous_hash: head.hash,
        record_hash: hash,
        record,
      });
      await trx('simulation_audit_head')
        .where({ id: 1 })
        .update({ sequence: head.sequence + 1, hash });
      await trx('simulation_run').where({ id }).update({ purged_at: now });
    }
    return { purged: true, id };
  });
}

export async function purgeRunnerEvidence(
  db: Knex,
  root: string,
  identity: BootstrapIdentity,
  id: string,
  days: number,
) {
  requireOperator(identity);
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
  return db.transaction(async trx => {
    const head = await lockRow(
      trx('simulation_audit_head').where({ id: 1 }),
      trx,
    ).first();
    const plan = await retentionPlan(trx, identity, days);
    const row = await trx('runner_evidence').where({ job_id: id }).first();
    if (!row)
      throw new BootstrapError(404, 'NOT_FOUND', 'Evidencia no encontrada.');
    if (
      !row.purged_at &&
      !plan.candidates.some(
        candidate => candidate.id === id && candidate.origin === 'REAL_LOCAL',
      )
    )
      throw new BootstrapError(
        409,
        'RETENTION_PROTECTED',
        'Evidencia protegida o no vencida.',
      );
    if (!/^[a-f0-9-]{36}$/.test(row.bundle_id))
      throw new BootstrapError(409, 'UNSAFE_PATH', 'ID de bundle inválido.');
    const resolvedRoot = await fs.realpath(root);
    const directory = path.join(resolvedRoot, row.bundle_id);
    try {
      const stat = await fs.lstat(directory);
      if (
        stat.isSymbolicLink() ||
        !stat.isDirectory() ||
        (await fs.realpath(directory)) !== directory
      )
        throw new BootstrapError(409, 'UNSAFE_PATH', 'Directorio inseguro.');
      await fs.rm(directory, { recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (!row.purged_at) {
      const now = Date.now();
      const record = JSON.stringify({
        sequence: head.sequence + 1,
        action: 'evidence.purged',
        runId: id,
        actor: identity.userEntityRef,
        timestamp: now,
        origin: 'REAL_LOCAL',
      });
      const recordHash = sha(head.hash + record);
      await trx('simulation_audit').insert({
        sequence: head.sequence + 1,
        previous_hash: head.hash,
        record_hash: recordHash,
        record,
      });
      await trx('simulation_audit_head')
        .where({ id: 1 })
        .update({ sequence: head.sequence + 1, hash: recordHash });
      await trx('runner_evidence')
        .where({ job_id: id })
        .update({ purged_at: now });
    }
    return { purged: true, id };
  });
}
