import { evaluateGate, qualityPolicy, ToolResult } from './gate';
import { collectRunnerGateTools } from './evidenceExport';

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
  it('supports NOT_APPLICABLE only when an explicit reason is provided (H12)', () => {
    const withReason = reports().map(r =>
      r.tool === 'sbom'
        ? {
            ...r,
            state: 'NOT_APPLICABLE' as const,
            notApplicableReason: 'Contrato APIOps sin imagen de contenedor',
          }
        : r,
    );
    expect(evaluateGate(sha, digest, withReason).decision).toBe('PASS');
    const withoutReason = reports().map(r =>
      r.tool === 'sbom' ? { ...r, state: 'NOT_APPLICABLE' as const } : r,
    );
    expect(evaluateGate(sha, digest, withoutReason).decision).toBe('ERROR');
  });
});

describe('runner gate report mapping (fixtures only)', () => {
  const sha = 'a'.repeat(40);
  const result = (): any => ({
    checkout: { sha },
    classification: 'PASSED',
    steps: ['lint', 'build', 'test'].map(name => ({
      name,
      exitCode: 0,
      timedOut: false,
    })),
    tests: { total: 6, skipped: 0 },
    coverage: { lines: 100 },
    image: { id: `sha256:${'b'.repeat(64)}` },
    scans: {
      source: {
        tools: [
          { tool: 'semgrep', status: 'OK' },
          { tool: 'trivy', target: 'fs', status: 'OK' },
          { tool: 'gitleaks', status: 'OK' },
        ],
        findings: [],
        findingsTruncated: false,
      },
      image: {
        tools: [{ tool: 'trivy', target: 'image', status: 'OK' }],
        findings: [],
        findingsTruncated: false,
        artifacts: { 'trivy-image.cdx.json': { digest: 'c'.repeat(64) } },
      },
    },
  });

  it('maps a complete real runner result to the existing deterministic policy', () => {
    const input = result();
    expect(
      evaluateGate(sha, input.image.id, collectRunnerGateTools(input)).decision,
    ).toBe('PASS');
  });

  it('fails closed on missing/truncated scanner reports and preserves blocking findings', () => {
    const absent = result();
    delete absent.scans.source.findings;
    expect(evaluateGate(sha, absent.image.id, collectRunnerGateTools(absent)).decision).toBe('ERROR');
    const duplicatedPhase = result();
    duplicatedPhase.scans.source.tools.push({ tool: 'trivy', target: 'fs', status: 'OK' });
    duplicatedPhase.scans.image.tools = [];
    expect(evaluateGate(sha, duplicatedPhase.image.id, collectRunnerGateTools(duplicatedPhase)).decision).toBe('ERROR');
    const incomplete = result();
    incomplete.scans.image.tools = [];
    expect(
      evaluateGate(sha, incomplete.image.id, collectRunnerGateTools(incomplete))
        .decision,
    ).toBe('ERROR');

    const truncated = result();
    truncated.scans.source.findingsTruncated = true;
    expect(
      evaluateGate(sha, truncated.image.id, collectRunnerGateTools(truncated))
        .decision,
    ).toBe('ERROR');

    const vulnerable = result();
    vulnerable.scans.image.findings = [{ tool: 'trivy', severity: 'HIGH' }];
    expect(
      evaluateGate(sha, vulnerable.image.id, collectRunnerGateTools(vulnerable))
        .decision,
    ).toBe('FAIL');
  });
});
