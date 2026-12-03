import { createHash } from 'node:crypto';

export const qualityPolicy = {
  version: 1,
  coverageMinimum: 80,
  requiredTools: [
    'build',
    'lint',
    'tests',
    'semgrep',
    'trivy',
    'gitleaks',
    'sbom',
  ],
  blockedSeverities: ['HIGH', 'CRITICAL'],
} as const;
export type ToolResult = {
  tool: string;
  sha: string;
  state: 'PASS' | 'FAIL' | 'ERROR' | 'NOT_APPLICABLE';
  notApplicableReason?: string;
  testCount?: number;
  coverage?: number;
  findings?: { severity: string }[];
};
/** Pure decision only: callers must obtain real tool reports and persist the subject. */
export function evaluateGate(
  sha: string,
  artifactDigest: string,
  reports: ToolResult[],
) {
  const policyDigest = createHash('sha256')
    .update(JSON.stringify(qualityPolicy))
    .digest('hex');
  const errors: string[] = [];
  const failures: string[] = [];
  if (
    !/^[a-f0-9]{40}$/.test(sha) ||
    !/^sha256:[a-f0-9]{64}$/.test(artifactDigest)
  )
    errors.push('INVALID_SUBJECT');
  for (const tool of qualityPolicy.requiredTools) {
    const matches = reports.filter(report => report.tool === tool);
    if (matches.length !== 1) {
      errors.push(`${tool}:MISSING_OR_DUPLICATE`);
      continue;
    }
    const report = matches[0];
    if (report.state === 'NOT_APPLICABLE') {
      if (
        report.sha !== sha ||
        typeof report.notApplicableReason !== 'string' ||
        report.notApplicableReason.trim().length < 5
      ) {
        errors.push(`${tool}:INVALID_NOT_APPLICABLE`);
      }
      continue;
    }
    if (
      report.sha !== sha ||
      !['PASS', 'FAIL', 'ERROR'].includes(report.state) ||
      report.state === 'ERROR'
    ) {
      errors.push(`${tool}:INVALID_OR_ERROR`);
      continue;
    }
    if (report.state === 'FAIL') failures.push(`${tool}:FAILED`);
    if (tool === 'tests') {
      if (!Number.isInteger(report.testCount) || report.testCount! <= 0)
        failures.push('tests:NO_TESTS');
      if (
        !Number.isFinite(report.coverage) ||
        report.coverage! < qualityPolicy.coverageMinimum ||
        report.coverage! > 100
      )
        failures.push('tests:COVERAGE');
    }
    if (['semgrep', 'trivy', 'gitleaks'].includes(tool)) {
      if (!Array.isArray(report.findings)) {
        errors.push(`${tool}:MISSING_FINDINGS`);
        continue;
      }
      for (const finding of report.findings) {
        if (
          !['INFO', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(
            finding.severity,
          )
        )
          errors.push(`${tool}:UNKNOWN_SEVERITY`);
        if (
          ['HIGH', 'CRITICAL'].includes(finding.severity) ||
          tool === 'gitleaks'
        )
          failures.push(`${tool}:BLOCKING_FINDING`);
      }
    }
  }
  return {
    decision: errors.length ? 'ERROR' : (failures.length && 'FAIL') || 'PASS',
    sha,
    artifactDigest,
    policyDigest,
    reasons: [...new Set([...errors, ...failures])],
    evaluatedAt: new Date().toISOString(),
  };
}
