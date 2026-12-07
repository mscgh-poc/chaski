import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { rootDir } from './common.mjs';
import { withLocalIdentity } from './local-identity.mjs';

const execute = promisify(execFile);

function arg(name) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

const jobId = arg('job');
const sha = arg('sha');
const digest = arg('digest');
const policyDigest = arg('policy-digest');
const image = arg('image');
const dastReportPath = arg('dast-report');
const dastSha256 = arg('dast-sha256');

assert(jobId && sha && digest && policyDigest && image && dastReportPath && dastSha256,
  'Uso: node chaski/scripts/h09-promote-e2e.mjs --job <id> --sha <sha> --digest <sha256:...> --policy-digest <hex64> --image <tag> --dast-report <path> --dast-sha256 <hex64>');

const configDigest = createHash('sha256')
  .update(`chaski-h09-config-v1:${sha}:${digest}`)
  .digest('hex');
const altConfigDigest = createHash('sha256')
  .update(`chaski-h09-config-v2-changed:${sha}:${digest}`)
  .digest('hex');

const base = `http://127.0.0.1:${process.env.CHASKI_BACKEND_PORT || '7008'}/api/chaski`;

async function api(token, method, route, body) {
  const res = await fetch(`${base}${route}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, ok: res.ok, body: json };
}

async function main() {
  const dastSummary = JSON.parse(await fs.readFile(dastReportPath, 'utf8'));
  assert.equal(dastSummary.decision, 'PASS', `DAST debe ser PASS, recibido: ${dastSummary.decision}`);

  const evidence = {
    checkedAt: new Date().toISOString(),
    origin: 'REAL_LOCAL',
    jobId,
    sha,
    digest,
    policyDigest,
    configDigest,
    dastReportSha256: dastSha256,
    checks: {},
  };

  // 1. Viewer RBAC checks
  await withLocalIdentity('viewer', async viewerToken => {
    const preflightViewer = await api(viewerToken, 'GET', `/deployments/qa/${jobId}/preflight`);
    assert.equal(preflightViewer.status, 404, `viewer preflight esperaba 404, recibió ${preflightViewer.status}`);
    const dastViewer = await api(viewerToken, 'POST', '/dast/runs', { jobId });
    assert.equal(dastViewer.status, 403, `viewer POST /dast/runs esperaba 403, recibió ${dastViewer.status}`);
    evidence.checks.viewerBlocked = { preflightStatus: preflightViewer.status, dastPostStatus: dastViewer.status };
  });

  // 2. Operator records real OWASP ZAP DAST run & verifies preflight
  await withLocalIdentity('operator', async opToken => {
    const before = await api(opToken, 'GET', `/deployments/qa/${jobId}/preflight?configDigest=${configDigest}`);
    assert.equal(before.status, 200);
    assert.equal(before.body.eligible, false, 'Preflight antes de DAST debe ser eligible=false');
    evidence.checks.preflightBeforeDast = before.body;

    const recorded = await api(opToken, 'POST', '/dast/runs', {
      jobId,
      sha,
      digest,
      policyDigest,
      configDigest,
      scanner: 'owasp-zap',
      scanTypes: dastSummary.scanTypes,
      decision: dastSummary.decision,
      highCount: dastSummary.counts.high,
      mediumCount: dastSummary.counts.medium,
      lowCount: dastSummary.counts.low,
      infoCount: dastSummary.counts.info,
      reportSha256: dastSha256,
      reportPath: path.relative(rootDir, dastReportPath).replace(/\\/g, '/'),
      summary: { counts: dastSummary.counts, scanTypes: dastSummary.scanTypes },
    });
    assert.equal(recorded.status, 200, `POST /dast/runs falló: ${JSON.stringify(recorded.body)}`);
    evidence.checks.dastRecorded = recorded.body;

    const after = await api(opToken, 'GET', `/deployments/qa/${jobId}/preflight?configDigest=${configDigest}`);
    assert.equal(after.status, 200);
    assert.equal(after.body.eligible, true, `Preflight tras DAST debe ser eligible=true: ${JSON.stringify(after.body)}`);
    evidence.checks.preflightAfterDast = after.body;

    const changedConfig = await api(opToken, 'GET', `/deployments/qa/${jobId}/preflight?configDigest=${altConfigDigest}`);
    assert.equal(changedConfig.status, 200);
    assert.equal(changedConfig.body.eligible, false, 'Cambio de configDigest debe invalidar DAST');
    evidence.checks.configInvalidation = changedConfig.body;
  });

  // 3. Developer requests QA promotion, operator deploys to kind chaski-qa & completes HEALTHY
  let qaPromoId;
  await withLocalIdentity('developer', async devToken => {
    const qaReq = await api(devToken, 'POST', '/promotions', {
      jobId,
      targetEnv: 'qa',
      configDigest,
    });
    assert.equal(qaReq.status, 200, `POST /promotions qa falló: ${JSON.stringify(qaReq.body)}`);
    assert.equal(qaReq.body.state, 'APPROVED');
    qaPromoId = qaReq.body.id;
    evidence.checks.qaRequested = qaReq.body;
  });

  const { stdout: qaKindOut } = await execute('pwsh', [
    '-NoProfile', '-File', path.join(rootDir, 'chaski/scripts/kind-promote.ps1'),
    '-TargetEnv', 'qa', '-Image', image, '-Sha', sha, '-Digest', digest, '-ConfigDigest', configDigest,
  ], { cwd: rootDir, timeout: 180_000 });
  const qaKind = JSON.parse(qaKindOut.trim().split(/\r?\n/).pop());
  assert.equal(qaKind.state, 'HEALTHY');
  evidence.checks.qaKindDeploy = qaKind;

  await withLocalIdentity('operator', async opToken => {
    const qaDone = await api(opToken, 'POST', `/promotions/${qaPromoId}/complete`, {
      state: 'HEALTHY',
      observedCommit: qaKind.observedCommit,
    });
    assert.equal(qaDone.status, 200, `complete qa falló: ${JSON.stringify(qaDone.body)}`);
    assert.equal(qaDone.body.state, 'HEALTHY');
    evidence.checks.qaCompleted = qaDone.body;
  });

  // 4. Developer requests prod-local promotion (PENDING_APPROVAL) and cannot self-approve
  let prodPromoId;
  await withLocalIdentity('developer', async devToken => {
    const prodReq = await api(devToken, 'POST', '/promotions', {
      jobId,
      targetEnv: 'prod-local',
      configDigest,
    });
    assert.equal(prodReq.status, 200, `POST /promotions prod-local falló: ${JSON.stringify(prodReq.body)}`);
    assert.equal(prodReq.body.state, 'PENDING_APPROVAL');
    prodPromoId = prodReq.body.id;
    evidence.checks.prodRequested = prodReq.body;

    const selfApprove = await api(devToken, 'POST', `/promotions/${prodPromoId}/approve`, {
      digest,
      policyDigest,
      configDigest,
    });
    assert.equal(selfApprove.status, 403, `Self-approval esperaba 403, recibió ${selfApprove.status}`);
    evidence.checks.selfApproveBlocked = { status: selfApprove.status, body: selfApprove.body };
  });

  // 5. Distinct approver tests subject mismatch (409) then approves exact subject (200)
  await withLocalIdentity('approver', async appToken => {
    const mismatch = await api(appToken, 'POST', `/promotions/${prodPromoId}/approve`, {
      digest,
      policyDigest,
      configDigest: altConfigDigest,
    });
    assert.equal(mismatch.status, 409, `Subject mismatch esperaba 409, recibió ${mismatch.status}`);
    evidence.checks.subjectMismatchBlocked = { status: mismatch.status, body: mismatch.body };

    const approved = await api(appToken, 'POST', `/promotions/${prodPromoId}/approve`, {
      digest,
      policyDigest,
      configDigest,
    });
    assert.equal(approved.status, 200, `Approver falló: ${JSON.stringify(approved.body)}`);
    assert.equal(approved.body.state, 'APPROVED');
    evidence.checks.prodApproved = approved.body;
  });

  // 6. Operator promotes exact digest to kind chaski-prod-local & completes HEALTHY
  const { stdout: prodKindOut } = await execute('pwsh', [
    '-NoProfile', '-File', path.join(rootDir, 'chaski/scripts/kind-promote.ps1'),
    '-TargetEnv', 'prod-local', '-Image', image, '-Sha', sha, '-Digest', digest, '-ConfigDigest', configDigest,
  ], { cwd: rootDir, timeout: 180_000 });
  const prodKind = JSON.parse(prodKindOut.trim().split(/\r?\n/).pop());
  assert.equal(prodKind.state, 'HEALTHY');
  evidence.checks.prodKindDeploy = prodKind;

  await withLocalIdentity('operator', async opToken => {
    const prodDone = await api(opToken, 'POST', `/promotions/${prodPromoId}/complete`, {
      state: 'HEALTHY',
      observedCommit: prodKind.observedCommit,
    });
    assert.equal(prodDone.status, 200, `complete prod-local falló: ${JSON.stringify(prodDone.body)}`);
    assert.equal(prodDone.body.state, 'HEALTHY');
    evidence.checks.prodCompleted = prodDone.body;

    // 7. H13 real metrics verification on prod-local (JSON + CSV)
    const metricsJson = await api(opToken, 'GET', '/metrics?environment=prod-local&origin=REAL_LOCAL&windowDays=7');
    assert.equal(metricsJson.status, 200);
    assert.equal(metricsJson.body.metrics.deploymentFrequency.status, 'OK');
    assert(metricsJson.body.metrics.deploymentFrequency.count >= 1, 'Se esperaba >= 1 despliegue prod-local real');

    const metricsCsv = await api(opToken, 'GET', '/metrics/export?format=csv&environment=prod-local&origin=REAL_LOCAL&windowDays=7');
    assert.equal(metricsCsv.status, 200);
    assert(String(metricsCsv.body).includes('REAL_LOCAL,prod-local,7,deploymentFrequency,OK'));

    evidence.checks.h13MetricsProdLocal = metricsJson.body;
    evidence.checks.h13MetricsCsvSample = String(metricsCsv.body).trim();
  });

  const outDir = path.join(rootDir, 'chaski/evidence/dev-sessions/H09-H13-live');
  await fs.mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, 'checks.json');
  await fs.writeFile(outFile, JSON.stringify(evidence, null, 2), 'utf8');
  console.log(JSON.stringify({
    status: 'OK',
    evidenceFile: outFile,
    qaCommit: qaKind.observedCommit,
    prodCommit: prodKind.observedCommit,
    prodFrequency: evidence.checks.h13MetricsProdLocal.metrics.deploymentFrequency,
    prodLeadTime: evidence.checks.h13MetricsProdLocal.metrics.leadTime,
    prodCfr: evidence.checks.h13MetricsProdLocal.metrics.changeFailureRate,
  }, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
