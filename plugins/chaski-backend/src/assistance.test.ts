import { proposeFix, validateFixDiff, validateManifests } from './assistance';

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
