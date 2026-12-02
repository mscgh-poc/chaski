import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { jobTag, redact, sanitizedEnv } from './isolation.mjs';
import { runCommand } from './process.mjs';
import { copyOut, createVolume, removeVolume } from './volume.mjs';

// H06.3: Semgrep, Trivy and Gitleaks run as pinned containers over the pristine
// checkout (read-only), without network except Trivy's DB refresh. Native output,
// SARIF and CycloneDX are kept; findings are normalized with the policy mapping.

const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
const digestOf = text => `sha256:${createHash('sha256').update(text).digest('hex')}`;
const fingerprint = parts => digestOf(parts.map(p => String(p ?? '')).join('|')).slice(7, 27);

export const TRIVY_CACHE = 'chaski-trivy-cache';

function scannerArgs({ name, image, workspace, out, network = 'none', extraMounts = [], entrypoint, command }) {
  return [
    'run', '--rm', '--name', name, '--label', 'chaski.runner=scanner',
    '--network', network, '--read-only', '--tmpfs', '/tmp:rw,exec,nosuid,nodev,size=512m',
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', '1000:1000',
    '--cpus', '1', '--memory', '2048m', '--pids-limit', '512',
    '--env', 'HOME=/tmp', '--env', 'SEMGREP_SEND_METRICS=off',
    ...(workspace ? ['--mount', `type=volume,source=${workspace},target=/workspace,readonly`] : []),
    '--mount', `type=volume,source=${out},target=/out`,
    ...extraMounts.flatMap(m => ['--mount', m]),
    ...(entrypoint ? ['--entrypoint', entrypoint] : []),
    image,
    ...command,
  ];
}

// ---------- normalization (pure, unit tested) ----------

export function normalizeSemgrep(json) {
  if (!Array.isArray(json?.results) || !Array.isArray(json?.errors)) throw new Error('semgrep: JSON inválido');
  return json.results.map(r => {
    const raw = r.extra?.metadata?.['chaski-severity'];
    // Semgrep prefixes ids with the config path ("rules.chaski..."); keep the canonical id.
    const ruleId = String(r.check_id).replace(/^.*?(?=chaski\.)/, '');
    return {
      tool: 'semgrep',
      ruleId,
      severity: SEVERITIES.includes(raw) ? raw : 'UNCLASSIFIED',
      rawSeverity: raw ?? r.extra?.severity ?? null,
      title: r.extra?.message ?? r.check_id,
      location: { path: r.path?.replace(/^\/workspace\/src\//, ''), line: r.start?.line ?? null },
      fingerprint: fingerprint(['semgrep', ruleId, r.path, r.start?.line]),
    };
  });
}

export function normalizeTrivy(json, mapping, target) {
  if (!Array.isArray(json?.Results)) throw new Error('trivy: JSON inválido');
  const findings = [];
  for (const result of json.Results) {
    for (const v of result.Vulnerabilities ?? [])
      findings.push({
        tool: 'trivy',
        category: target === 'image' ? 'image' : 'sca',
        ruleId: v.VulnerabilityID,
        severity: mapping[v.Severity] ?? 'UNCLASSIFIED',
        rawSeverity: v.Severity,
        title: v.Title ?? v.VulnerabilityID,
        package: v.PkgName,
        installedVersion: v.InstalledVersion,
        fixedVersion: v.FixedVersion || null,
        fixAvailable: Boolean(v.FixedVersion),
        location: { path: result.Target, line: null },
        fingerprint: fingerprint(['trivy', target, v.VulnerabilityID, v.PkgName, v.InstalledVersion, result.Target]),
      });
    for (const m of result.Misconfigurations ?? []) {
      if (m.Status !== 'FAIL') continue;
      findings.push({
        tool: 'trivy',
        category: 'iac',
        ruleId: m.AVDID ?? m.ID,
        severity: mapping[m.Severity] ?? 'UNCLASSIFIED',
        rawSeverity: m.Severity,
        title: m.Title ?? m.ID,
        location: { path: result.Target, line: m.CauseMetadata?.StartLine ?? null },
        fingerprint: fingerprint(['trivy', 'iac', m.ID, result.Target, m.CauseMetadata?.StartLine]),
      });
    }
  }
  return findings;
}

export function normalizeGitleaks(json, severity) {
  if (!Array.isArray(json)) throw new Error('gitleaks: JSON inválido');
  return json.map(f => ({
    tool: 'gitleaks',
    category: 'secret',
    ruleId: `gitleaks.${f.RuleID}`,
    severity,
    rawSeverity: null,
    title: f.Description ?? f.RuleID,
    // Never keep the secret itself, even redacted by gitleaks.
    location: { path: f.File, line: f.StartLine ?? null, commit: f.Commit ?? null },
    fingerprint: fingerprint(['gitleaks', f.RuleID, f.File, f.StartLine, f.Commit]),
  }));
}

export function summarize(findings) {
  const bySeverity = Object.fromEntries([...SEVERITIES, 'UNCLASSIFIED'].map(s => [s, 0]));
  for (const f of findings) bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
  return { total: findings.length, bySeverity };
}

// ---------- execution ----------

async function readJson(file) {
  try {
    const text = await fs.readFile(file, 'utf8');
    if (!text.trim()) return { parse: 'EMPTY' };
    return { parse: 'OK', value: JSON.parse(text), digest: digestOf(text) };
  } catch (error) {
    return { parse: error.code === 'ENOENT' ? 'MISSING' : 'INVALID' };
  }
}

/** Refresh Trivy's vulnerability DB (only step with network) and report its age. */
async function trivyDb({ image, env, out, prefix, maxAgeHours }) {
  const update = await runCommand('docker', scannerArgs({
    name: `${prefix}-trivydb`, image, out, network: 'bridge',
    extraMounts: [`type=volume,source=${TRIVY_CACHE},target=/cache`],
    command: ['--cache-dir', '/cache', 'image', '--download-db-only', '--no-progress', '--quiet'],
  }), { env, timeoutMs: 300000 });
  const meta = await runCommand('docker', scannerArgs({
    name: `${prefix}-trivymeta`, image, out, entrypoint: 'cat',
    extraMounts: [`type=volume,source=${TRIVY_CACHE},target=/cache,readonly`],
    command: ['/cache/db/metadata.json'],
  }), { env, timeoutMs: 60000 });
  let updatedAt = null;
  try { updatedAt = JSON.parse(meta.stdout).UpdatedAt; } catch { /* handled below */ }
  const ageHours = updatedAt ? (Date.now() - Date.parse(updatedAt)) / 3600000 : null;
  return {
    updateExitCode: update.exitCode,
    updatedAt,
    ageHours: ageHours === null ? null : Math.round(ageHours * 10) / 10,
    fresh: ageHours !== null && ageHours <= maxAgeHours,
  };
}

export async function ensureTrivyCache(image, env) {
  await runCommand('docker', ['volume', 'create', '--label', 'chaski.runner=trivy-cache', TRIVY_CACHE], { env });
  // The scanners run as UID 1000; trusted chown with minimal capabilities.
  await runCommand('docker', ['run', '--rm', '--network', 'none', '--cap-drop', 'ALL', '--cap-add', 'CHOWN',
    '--security-opt', 'no-new-privileges', '--entrypoint', 'chown',
    '--mount', `type=volume,source=${TRIVY_CACHE},target=/cache`, image, '-R', '1000:1000', '/cache'], { env });
}

/**
 * Runs all scanners over the pristine checkout. Returns per-tool status and the
 * normalized findings; any missing/invalid required output marks that tool ERROR.
 */
export async function runScanners({ job, workspace, policy, policyDir, artifactsRoot, helperImage, phase = 'source', imageTag = null, secrets = [] }) {
  const env = sanitizedEnv(process.env);
  const tag = jobTag(job);
  const prefix = `chaski-job-${tag}`;
  const out = `chaski-ws-out-${tag}-${phase === 'image' ? 'image' : 'source'}`;
  const scanners = policy.scanners;
  const tools = [];
  const findings = [];
  await createVolume(out, helperImage);
  const keep = path.join(artifactsRoot, `${job.id}-${job.attempt}`, 'scans');
  await fs.mkdir(keep, { recursive: true });
  const artifacts = {};
  const collect = async file => {
    const local = path.join(keep, file);
    const copied = await copyOut(out, `/workspace/${file}`, local, helperImage);
    if (!copied) return undefined;
    const result = await readJson(local);
    artifacts[file] = { file: path.relative(artifactsRoot, local).replace(/\\/g, '/'), digest: result.digest ?? null };
    return result;
  };
  const exec = async (tool, step, args, timeoutSeconds = policy.timeouts.scanSeconds) => {
    const r = await runCommand('docker', args, { env, timeoutMs: timeoutSeconds * 1000,
      onTimeout: () => runCommand('docker', ['kill', '--', `${prefix}-${step}`], { env }) });
    return { step, exitCode: r.exitCode, timedOut: r.timedOut, durationMs: r.durationMs,
      stderr: redact(r.stderr.slice(-1500), secrets, 1500) };
  };
  try {
    // ---- Semgrep (SAST) ----
    if (phase === 'source') {
      const rulesFile = path.join(policyDir, scanners.semgrep.rules);
      const rulesText = await fs.readFile(rulesFile, 'utf8');
      const rulesMount = `type=bind,source=${path.dirname(rulesFile)},target=/rules,readonly`;
      const base = ['semgrep', 'scan', '--config', `/rules/${path.basename(rulesFile)}`, '--metrics=off',
        '--disable-version-check', '--quiet', '/workspace/src'];
      const run = await exec('semgrep', 'semgrep', scannerArgs({ name: `${prefix}-semgrep`, image: scanners.semgrep.image,
        workspace: workspace.volume, out, extraMounts: [rulesMount],
        command: [...base, '--json-output=/out/semgrep.json', '--sarif-output=/out/semgrep.sarif'] }));
      const json = await collect('semgrep.json');
      await collect('semgrep.sarif');
      const entry = { tool: 'semgrep', image: scanners.semgrep.image, rules: scanners.semgrep.rules,
        rulesDigest: digestOf(rulesText.replace(/\r\n/g, '\n')), steps: [run], parse: json?.parse ?? 'MISSING' };
      try {
        if (json?.parse !== 'OK') throw new Error('salida ausente');
        entry.version = json.value.version ?? null;
        entry.scannedFiles = json.value.paths?.scanned?.length ?? null;
        entry.engineErrors = json.value.errors.length;
        const list = normalizeSemgrep(json.value);
        findings.push(...list);
        // Semgrep: 0 = ok, 1 = findings with --error; anything else or engine errors = ERROR.
        entry.status = run.exitCode === 0 && entry.engineErrors === 0 ? 'OK' : 'ERROR';
      } catch (error) {
        entry.status = 'ERROR';
        entry.error = error.message;
      }
      tools.push(entry);
    }
    // ---- Trivy (SCA + IaC on the checkout, image when built) ----
    {
      const trivy = scanners.trivy;
      const cache = `type=volume,source=${TRIVY_CACHE},target=/cache`;
      await ensureTrivyCache(trivy.image, env);
      const db = await trivyDb({ image: trivy.image, env, out, prefix, maxAgeHours: trivy.dbMaxAgeHours });
      const targets = phase === 'source' ? [{ target: 'fs', args: ['fs', '/workspace/src'], mounts: [], scanners: trivy.scanners }] : [];
      let imageTar;
      if (phase === 'image' && imageTag) {
        imageTar = path.join(artifactsRoot, `${job.id}-${job.attempt}`, 'image.tar');
        const save = await runCommand('docker', ['save', '--output', imageTar, imageTag], { env, timeoutMs: 300000 });
        if (save.exitCode === 0)
          targets.push({ target: 'image', args: ['image', '--input', '/images/image.tar'],
            mounts: [`type=bind,source=${path.dirname(imageTar)},target=/images,readonly`], scanners: ['vuln'] });
        else targets.push({ target: 'image', saveFailed: true });
      }
      for (const t of targets) {
        const entry = { tool: 'trivy', target: t.target, image: trivy.image, db, steps: [] };
        if (t.saveFailed) {
          tools.push({ ...entry, status: 'ERROR', parse: 'MISSING', error: 'docker save falló' });
          continue;
        }
        const json = `trivy-${t.target}.json`;
        entry.steps.push(await exec('trivy', `trivy${t.target}`, scannerArgs({
          name: `${prefix}-trivy${t.target}`, image: trivy.image, workspace: workspace.volume, out,
          // Trivy opens its BoltDB with a lock, so the dedicated cache volume is writable.
          extraMounts: [cache, ...t.mounts],
          command: ['--cache-dir', '/cache', ...t.args, '--skip-db-update', '--offline-scan', '--scanners', t.scanners.join(','),
            '--list-all-pkgs', '--format', 'json', '--output', `/out/${json}`, '--quiet'],
        })));
        for (const [format, ext] of [['cyclonedx', 'cdx.json'], ['sarif', 'sarif']])
          entry.steps.push(await exec('trivy', `trivy${t.target}${format}`, scannerArgs({
            name: `${prefix}-trivy${t.target}${format}`, image: trivy.image, out,
            extraMounts: [cache],
            command: ['--cache-dir', '/cache', 'convert', '--format', format, '--output', `/out/trivy-${t.target}.${ext}`, `/out/${json}`],
          })));
        const parsed = await collect(json);
        await collect(`trivy-${t.target}.cdx.json`);
        await collect(`trivy-${t.target}.sarif`);
        entry.parse = parsed?.parse ?? 'MISSING';
        try {
          if (parsed?.parse !== 'OK') throw new Error('salida ausente');
          entry.version = parsed.value.Trivy?.Version ?? null;
          const list = normalizeTrivy(parsed.value, trivy.severity, t.target);
          findings.push(...list);
          const stepsOk = entry.steps.every(s => s.exitCode === 0 && !s.timedOut);
          entry.status = stepsOk && db.fresh ? 'OK' : 'ERROR';
          if (!db.fresh) entry.error = `Base de vulnerabilidades no vigente (${db.updatedAt ?? 'desconocida'})`;
        } catch (error) {
          entry.status = 'ERROR';
          entry.error = error.message;
        }
        tools.push(entry);
      }
      if (imageTar) await fs.rm(imageTar, { force: true });
    }
    // ---- Gitleaks (reachable history, never a shallow clone) ----
    if (phase === 'source') {
      const gl = scanners.gitleaks;
      const entry = { tool: 'gitleaks', image: gl.image, history: gl.history, steps: [] };
      const base = ['git', '/workspace/src', '--log-opts=--all', '--redact', '--no-banner', '--exit-code', '0'];
      entry.steps.push(await exec('gitleaks', 'gitleaks', scannerArgs({ name: `${prefix}-gitleaks`, image: gl.image,
        workspace: workspace.volume, out, command: [...base, '--report-format', 'json', '--report-path', '/out/gitleaks.json'] })));
      entry.steps.push(await exec('gitleaks', 'gitleakssarif', scannerArgs({ name: `${prefix}-gitleakssarif`, image: gl.image,
        workspace: workspace.volume, out, command: [...base, '--report-format', 'sarif', '--report-path', '/out/gitleaks.sarif'] })));
      const parsed = await collect('gitleaks.json');
      await collect('gitleaks.sarif');
      entry.parse = parsed?.parse ?? 'MISSING';
      try {
        if (parsed?.parse !== 'OK') throw new Error('salida ausente');
        findings.push(...normalizeGitleaks(parsed.value, gl.severity));
        entry.commitsScanned = /(\d+) commits scanned/.exec(entry.steps[0].stderr)?.[1] ?? null;
        entry.status = entry.steps.every(s => s.exitCode === 0 && !s.timedOut) ? 'OK' : 'ERROR';
      } catch (error) {
        entry.status = 'ERROR';
        entry.error = error.message;
      }
      tools.push(entry);
    }
  } finally {
    await removeVolume(out);
  }
  // Full normalized list as an artifact; the job result carries a bounded copy.
  const normalized = JSON.stringify({ findings }, null, 2);
  const normalizedFile = path.join(keep, `findings.${phase}.json`);
  await fs.writeFile(normalizedFile, normalized);
  artifacts[`findings.${phase}.json`] = { file: path.relative(artifactsRoot, normalizedFile).replace(/\\/g, '/'), digest: digestOf(normalized) };
  return {
    phase,
    status: tools.length > 0 && tools.every(t => t.status === 'OK') ? 'OK' : 'ERROR',
    tools: tools.map(t => ({ ...t, steps: t.steps.map(s => ({ ...s, stderr: s.exitCode === 0 ? undefined : s.stderr })) })),
    summary: summarize(findings),
    findings: findings.slice(0, 40),
    findingsTruncated: findings.length > 40,
    artifacts,
  };
}
