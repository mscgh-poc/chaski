import {
  applyFixProposal,
  applyUnifiedDiffToFiles,
  proposeFix,
  validateFixDiff,
  validateManifests,
} from './assistance';
import { updateDockerfileBaseImage } from './maintenance';

const dev = {
  userEntityRef: 'user:default/developer',
  ownershipEntityRefs: ['group:default/chaski-development'],
};
const patch =
  '--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-const x = 1;\n+const x = 2;\n';
describe('Fix proposal bounds and provider isolation', () => {
  it('accepts a bounded diff while refusing unsafe paths, counts and instructions', () => {
    expect(validateFixDiff(patch)).toMatchObject({
      changedLines: 2,
      applied: false,
    });
    for (const diff of [
      patch.replaceAll('src/app.ts', '../.env'),
      patch.replaceAll('src/app.ts', 'src/auth.ts'),
      patch.replace('@@ -1 +1 @@', '@@ -2,9 +2,9 @@'),
      patch.replace('const x = 2;', '// @ts-ignore'),
      `${patch}${patch}`,
      patch.replace('const x = 2;', 'eval(input);'),
    ])
      expect(() => validateFixDiff(diff)).toThrow();
  });
  it('never falls back to cloud and explicitly labels fixtures', async () => {
    await expect(
      proposeFix(
        dev,
        { provider: 'ollama', context: 'fix' },
        { enabled: false },
      ),
    ).rejects.toMatchObject({ code: 'MODEL_DISABLED' });
    expect(
      await proposeFix(dev, { provider: 'fixture' }, { enabled: false }),
    ).toMatchObject({ origin: 'SIMULATED', applied: false });
    await expect(
      proposeFix(
        { ...dev, ownershipEntityRefs: [] },
        { provider: 'fixture' },
        { enabled: false },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('requests a structured non-empty diff and validates the local proposal', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          response: JSON.stringify({
            explanation: 'Correct the implementation.',
            risks: [],
            diff: patch,
          }),
        }),
        { status: 200 },
      ),
    );
    try {
      await expect(
        proposeFix(
          dev,
          { provider: 'ollama', context: 'A source fix is needed.' },
          { enabled: true, model: 'llama3.2:latest' },
        ),
      ).resolves.toMatchObject({
        origin: 'REAL_LOCAL',
        diff: patch,
        changedLines: 2,
        requiresReview: true,
      });
      const request = fetchMock.mock.calls[0][1] as RequestInit;
      const body = JSON.parse(String(request.body));
      expect(body.format.properties.diff.minLength).toBe(1);
      expect(body.system).toContain('Valid diff example:');
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('returns a specific guardrail error for an empty model diff', async () => {
    const response = () =>
      new Response(
        JSON.stringify({
          response: JSON.stringify({
            explanation: 'No change.',
            risks: [],
            diff: '',
          }),
        }),
        { status: 200 },
      );
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(response());
    try {
      const rejection = await proposeFix(
        dev,
        { provider: 'ollama', context: 'A source fix is needed.' },
        { enabled: true, model: 'llama3.2:latest' },
      ).then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(rejection).toMatchObject({
        status: 422,
        code: 'FIX_GUARDRAILS',
      });
      expect(rejection instanceof Error ? rejection.message : '').toContain(
        'Ruta o cabecera no permitida',
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('retries one rejected test-file diff, then validates the source-only proposal', async () => {
    const invalidDiff =
      '--- a/test/app.test.ts\n+++ b/test/app.test.ts\n@@ -1 +1 @@\n-old\n+new\n';
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            response: JSON.stringify({
              explanation: 'Change the test.',
              risks: [],
              diff: invalidDiff,
            }),
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            response: JSON.stringify({
              explanation: 'Correct the implementation.',
              risks: [],
              diff: patch,
            }),
          }),
          { status: 200 },
        ),
      );
    try {
      await expect(
        proposeFix(
          dev,
          { provider: 'ollama', context: 'A test is failing.' },
          { enabled: true, model: 'llama3.2:latest' },
        ),
      ).resolves.toMatchObject({
        origin: 'REAL_LOCAL',
        diff: patch,
        files: ['src/app.ts'],
        requiresReview: true,
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const retryRequest = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
      expect(retryRequest.prompt).toContain('Your previous diff was rejected');
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('still rejects an unsafe diff after the single retry', async () => {
    const invalidDiff =
      '--- a/test/app.test.ts\n+++ b/test/app.test.ts\n@@ -1 +1 @@\n-old\n+new\n';
    const response = () =>
      new Response(
        JSON.stringify({
          response: JSON.stringify({
            explanation: 'Change the test.',
            risks: [],
            diff: invalidDiff,
          }),
        }),
        { status: 200 },
      );
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(response());
    try {
      await expect(
        proposeFix(
          dev,
          { provider: 'ollama', context: 'A test is failing.' },
          { enabled: true, model: 'llama3.2:latest' },
        ),
      ).rejects.toMatchObject({
        status: 422,
        code: 'FIX_GUARDRAILS',
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('reports an unavailable local Ollama endpoint separately', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('connection refused'));
    try {
      await expect(
        proposeFix(
          dev,
          { provider: 'ollama', context: 'A source fix is needed.' },
          { enabled: true, model: 'llama3.2:latest' },
        ),
      ).rejects.toMatchObject({
        status: 502,
        code: 'OLLAMA_UNAVAILABLE',
      });
    } finally {
      fetchMock.mockRestore();
    }
  });
});
describe('local manifest policy (not admission)', () => {
  const manifest = () => ({
    kind: 'Pod',
    metadata: {
      namespace: 'chaski-dev',
      labels: { 'app.kubernetes.io/name': 'demo' },
    },
    spec: {
      containers: [
        {
          name: 'app',
          image: `demo@sha256:${'a'.repeat(64)}`,
          securityContext: {
            runAsNonRoot: true,
            readOnlyRootFilesystem: true,
            allowPrivilegeEscalation: false,
            capabilities: { drop: ['ALL'] },
          },
          resources: {
            requests: { cpu: '100m', memory: '64Mi' },
            limits: { cpu: '1', memory: '128Mi' },
          },
        },
      ],
    },
  });
  it('checks ordinary and init containers, digest, namespaces and mounts', () => {
    expect(validateManifests([manifest()]).decision).toBe('PASS');
    const privileged: any = manifest();
    privileged.spec.containers[0].securityContext.privileged = true;
    expect(validateManifests([privileged]).decision).toBe('FAIL');
    const init: any = manifest();
    init.spec.initContainers = [{ name: 'init', image: 'latest' }];
    expect(validateManifests([init]).decision).toBe('FAIL');
    const host: any = manifest();
    host.spec.volumes = [{ name: 'host', hostPath: { path: '/' } }];
    expect(validateManifests([host]).decision).toBe('FAIL');
    expect(() => validateManifests([])).toThrow();
  });
});

describe('H10.3 deterministic unified-diff applier and H11.1 Dockerfile updater', () => {
  it('applies valid unified diffs strictly and rejects base drift', () => {
    const result = applyUnifiedDiffToFiles(
      { 'src/app.ts': 'const x = 1;\nexport const y = x;\n' },
      patch,
    );
    expect(result['src/app.ts']).toBe('const x = 2;\nexport const y = x;\n');
    expect(() =>
      applyUnifiedDiffToFiles({ 'src/app.ts': 'const x = 99;\n' }, patch),
    ).toThrow(expect.objectContaining({ code: 'BASE_CHANGED' }));
  });

  it('updates Dockerfile FROM lines deterministically with pinned digest', () => {
    const digest = `node:24.22.0-alpine@sha256:${'b'.repeat(64)}`;
    const { changed, updated } = updateDockerfileBaseImage(
      'FROM node:24.22.0-alpine AS build\nWORKDIR /app\nFROM node:24.22.0-alpine\n',
      digest,
    );
    expect(changed).toBe(true);
    expect(updated).toContain(`FROM ${digest} AS build`);
    expect(updated).toContain(`\nFROM ${digest}\n`);
    expect(updateDockerfileBaseImage(updated, digest).changed).toBe(false);
  });

  it('rejects guardrail-violating diffs with HTTP 400 REJECTED_BY_GUARDRAILS in applyFixProposal', async () => {
    await expect(
      applyFixProposal(
        {} as any,
        dev,
        { enabled: false },
        {
          repositoryId: '11111111-1111-1111-1111-111111111111',
          baseSha: 'a'.repeat(40),
          targetBranch: 'main',
          provider: 'fixture',
          diff: '--- a/test/app.test.ts\n+++ b/test/app.test.ts\n@@ -1 +1 @@\n-a\n+b\n',
        },
      ),
    ).rejects.toMatchObject({ status: 400, code: 'REJECTED_BY_GUARDRAILS' });
  });
});
