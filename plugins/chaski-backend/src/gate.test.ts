import { evaluateGate, qualityPolicy, ToolResult } from './gate';

describe('quality policy (isolated fixtures, not scanner results)', () => {
  const sha = 'a'.repeat(40);
  const digest = `sha256:${'b'.repeat(64)}`;
  const reports = (): ToolResult[] =>
    qualityPolicy.requiredTools.map(tool => ({
      tool,
      sha,
      state: 'PASS',
      findings: [],
      testCount: 6,
      coverage: 100,
    }));
  it('requires every report and the exact subject', () => {
    expect(evaluateGate(sha, digest, reports()).decision).toBe('PASS');
    expect(evaluateGate(sha, digest, []).decision).toBe('ERROR');
    const changed = reports();
    changed[0].sha = 'c'.repeat(40);
    expect(evaluateGate(sha, digest, changed).decision).toBe('ERROR');
  });
  it('blocks high severity, secrets, zero tests and insufficient coverage', () => {
    for (const change of [
      { tool: 'trivy', findings: [{ severity: 'HIGH' }] },
      { tool: 'gitleaks', findings: [{ severity: 'LOW' }] },
      { tool: 'tests', testCount: 0 },
      { tool: 'tests', coverage: 79 },
    ]) {
      const input = reports().map(r =>
        r.tool === change.tool ? { ...r, ...change } : r,
      );
      expect(evaluateGate(sha, digest, input).decision).toBe('FAIL');
    }
  });
  it('unknown severity or scanner errors cannot pass', () => {
    const input = reports();
    input[3].findings = [{ severity: 'UNKNOWN' }];
    expect(evaluateGate(sha, digest, input).decision).toBe('ERROR');
    input[3].state = 'ERROR';
    expect(evaluateGate(sha, digest, input).decision).toBe('ERROR');
  });
});
