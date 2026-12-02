import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGitleaks, normalizeSemgrep, normalizeTrivy, summarize } from '../src/scanners.mjs';

const mapping = { CRITICAL: 'CRITICAL', HIGH: 'HIGH', MEDIUM: 'MEDIUM', LOW: 'LOW', UNKNOWN: 'UNCLASSIFIED' };

test('semgrep severity comes from chaski metadata; missing mapping is UNCLASSIFIED', () => {
  const findings = normalizeSemgrep({
    errors: [],
    results: [
      { check_id: 'rules.chaski.js.eval-dynamic', path: '/workspace/src/src/app.ts', start: { line: 3 }, extra: { severity: 'ERROR', message: 'eval', metadata: { 'chaski-severity': 'HIGH' } } },
      { check_id: 'other.rule', path: '/workspace/src/x.ts', start: { line: 1 }, extra: { severity: 'ERROR', metadata: {} } },
    ],
  });
  assert.deepEqual(findings.map(f => [f.ruleId, f.severity, f.location.path]), [['chaski.js.eval-dynamic', 'HIGH', 'src/app.ts'], ['other.rule', 'UNCLASSIFIED', 'x.ts']]);
  assert.throws(() => normalizeSemgrep({}), /inválido/);
});

test('trivy keeps fix availability, maps UNKNOWN to UNCLASSIFIED and ignores passing checks', () => {
  const findings = normalizeTrivy({
    Results: [
      { Target: 'yarn.lock', Vulnerabilities: [
        { VulnerabilityID: 'CVE-1', PkgName: 'a', InstalledVersion: '1', FixedVersion: '2', Severity: 'CRITICAL' },
        { VulnerabilityID: 'CVE-2', PkgName: 'b', InstalledVersion: '1', Severity: 'UNKNOWN' },
      ] },
      { Target: 'Dockerfile', Misconfigurations: [
        { ID: 'DS002', AVDID: 'AVD-DS-0002', Severity: 'HIGH', Status: 'FAIL' },
        { ID: 'DS026', Severity: 'LOW', Status: 'PASS' },
      ] },
    ],
  }, mapping, 'fs');
  assert.deepEqual(findings.map(f => [f.category, f.ruleId, f.severity, f.fixAvailable ?? null]), [
    ['sca', 'CVE-1', 'CRITICAL', true], ['sca', 'CVE-2', 'UNCLASSIFIED', false], ['iac', 'AVD-DS-0002', 'HIGH', null],
  ]);
  assert.throws(() => normalizeTrivy({}, mapping, 'fs'));
});

test('gitleaks findings never carry the secret and are HIGH by policy', () => {
  const [finding] = normalizeGitleaks([{ RuleID: 'aws-access-token', File: 'config.ts', StartLine: 2, Commit: 'abc', Secret: 'REDACTED', Match: 'key = REDACTED' }], 'HIGH');
  assert.equal(finding.severity, 'HIGH');
  assert.ok(!JSON.stringify(finding).includes('REDACTED'));
  assert.deepEqual(summarize([finding]).bySeverity.HIGH, 1);
  assert.throws(() => normalizeGitleaks({}, 'HIGH'));
});
