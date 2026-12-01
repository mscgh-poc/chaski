import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_IMAGE, sanitizedEnv } from '../src/isolation.mjs';
import { loadPolicy } from '../src/pipeline.mjs';
import { runCommand } from '../src/process.mjs';
import { runScanners } from '../src/scanners.mjs';
import { removeVolume, seedVolume } from '../src/volume.mjs';

// FIXTURE_TEST: small repositories that must trigger each control, plus the clean
// skeleton. Real scanner containers; needs Docker, the pinned images and network
// for the Trivy DB refresh. Enable with CHASKI_RUNNER_DOCKER_TEST=1.
const enabled = process.env.CHASKI_RUNNER_DOCKER_TEST === '1';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const policyFile = path.join(root, 'chaski/policies/quality-gate.v1.json');
let base;

async function git(cwd, ...args) {
  const r = await runCommand('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', ...args], {
    cwd, env: sanitizedEnv(process.env, { GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' }),
  });
  assert.equal(r.exitCode, 0, r.stderr);
}

async function repo(name, files, history = []) {
  const src = path.join(base, name, 'src');
  await fs.mkdir(src, { recursive: true });
  await git(src, 'init', '-q', '-b', 'main');
  for (const step of history) {
    for (const [file, content] of Object.entries(step)) {
      const target = path.join(src, file);
      if (content === null) await fs.rm(target);
      else {
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, content);
      }
    }
    await git(src, 'add', '-A');
    await git(src, 'commit', '-q', '-m', 'fixture step');
  }
  for (const [file, content] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(src, file)), { recursive: true });
    await fs.writeFile(path.join(src, file), content);
  }
  await git(src, 'add', '-A');
  await git(src, 'commit', '-q', '--allow-empty', '-m', 'fixture head');
  const volume = `chaski-ws-fixture-scan-${name}`;
  await seedVolume(volume, src, DEFAULT_IMAGE);
  return { dir: path.join(base, name), source: src, volume };
}

const scan = async (name, workspace) => {
  const { policy } = await loadPolicy(policyFile);
  const job = { id: `${String(name.length).padStart(8, '0')}-0000-4000-8000-000000000000`, attempt: 1 };
  try {
    return await runScanners({ job, workspace, policy, policyDir: path.dirname(policyFile), artifactsRoot: path.join(base, 'artifacts', name), helperImage: DEFAULT_IMAGE, phase: 'source' });
  } finally {
    await removeVolume(workspace.volume);
  }
};

before(async () => {
  if (enabled) base = await fs.mkdtemp(path.join(os.tmpdir(), 'chaski-scan-'));
});
after(async () => {
  if (base) await fs.rm(base, { recursive: true, force: true });
});

test('each control fires on its fixture: SAST, SCA, IaC and a secret only in history', { skip: !enabled, timeout: 900000 }, async () => {
  // Synthetic AWS-shaped key assembled at runtime; it never appears literally in this file.
  const syntheticKey = ['AKIA', 'QYLPMN5HHHFPZAM2'].join('');
  const workspace = await repo('vulnerable', {
    'package.json': JSON.stringify({ name: 'fixture', version: '1.0.0', dependencies: { minimist: '1.2.0' } }),
    'yarn.lock': '# yarn lockfile v1\n\n\nminimist@1.2.0:\n  version "1.2.0"\n  resolved "https://registry.yarnpkg.com/minimist/-/minimist-1.2.0.tgz"\n  integrity sha1-o1AIsg9BOD7sH7kU9M1d95omQoQ=\n',
    'Dockerfile': 'FROM node:24.22.0-alpine\nCOPY . /app\nCMD ["node", "/app/index.js"]\n',
    'src/index.ts': 'export function run(input: string) {\n  return eval(input);\n}\n',
  }, [
    { 'config.ts': `export const awsKey = "${syntheticKey}";\nexport const awsSecret = "${'wJalrXUtnFEMI'}/K7MDENG/bPxRfiCYzEXAMPLEKEY";\n` },
    { 'config.ts': null },
  ]);
  const result = await scan('vulnerable', workspace);
  const rules = result.findings.map(f => `${f.tool}:${f.category ?? 'sast'}:${f.severity}:${f.ruleId}`);
  assert.equal(result.status, 'OK', JSON.stringify(result.tools.map(t => [t.tool, t.status, t.error])));
  assert.ok(rules.some(r => r === 'semgrep:sast:HIGH:chaski.js.eval-dynamic'), rules.join('\n'));
  assert.ok(rules.some(r => r.startsWith('trivy:sca:CRITICAL:') || r.startsWith('trivy:sca:HIGH:')), rules.join('\n'));
  assert.ok(rules.some(r => r.startsWith('trivy:iac:HIGH:')), rules.join('\n'));
  assert.ok(rules.some(r => r.startsWith('gitleaks:secret:HIGH:')), rules.join('\n'));
  assert.ok(!JSON.stringify(result).includes(syntheticKey), 'secret must be redacted');
  for (const file of ['semgrep.sarif', 'trivy-fs.cdx.json', 'trivy-fs.sarif', 'gitleaks.sarif', 'gitleaks.json'])
    assert.match(result.artifacts[file]?.digest ?? '', /^sha256:/, file);
});

test('the trusted skeleton has no HIGH/CRITICAL findings', { skip: !enabled, timeout: 900000 }, async () => {
  const skeleton = path.join(root, 'chaski/templates/microservice/skeleton');
  const files = {};
  for (const entry of await fs.readdir(skeleton, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath, entry.name);
    files[path.relative(skeleton, full)] = await fs.readFile(full, 'utf8');
  }
  const result = await scan('clean', await repo('clean', files));
  assert.equal(result.status, 'OK', JSON.stringify(result.tools.map(t => [t.tool, t.status, t.error])));
  assert.equal(result.summary.bySeverity.HIGH + result.summary.bySeverity.CRITICAL + result.summary.bySeverity.UNCLASSIFIED, 0, JSON.stringify(result.findings));
});

test('a missing scanner image is ERROR, not zero findings', { skip: !enabled, timeout: 300000 }, async () => {
  const { policy } = await loadPolicy(policyFile);
  const broken = structuredClone(policy);
  broken.scanners.semgrep.image = 'chaski-local/does-not-exist:0';
  const workspace = await repo('missing', { 'a.ts': 'export const a = 1;\n' });
  const job = { id: '99999999-0000-4000-8000-000000000000', attempt: 1 };
  try {
    const result = await runScanners({ job, workspace, policy: broken, policyDir: path.dirname(policyFile), artifactsRoot: path.join(base, 'artifacts', 'missing'), helperImage: DEFAULT_IMAGE, phase: 'source' });
    assert.equal(result.status, 'ERROR');
    assert.equal(result.tools.find(t => t.tool === 'semgrep').status, 'ERROR');
  } finally {
    await removeVolume(workspace.volume);
  }
});
