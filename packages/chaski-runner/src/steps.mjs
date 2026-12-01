import { isSecretName } from './isolation.mjs';

/**
 * H06.1 step: proves, from inside the job container, that the isolation holds.
 * It runs the pinned Node image against the checked-out sources; it does not
 * evaluate quality (that is H06.2+).
 */
export const ISOLATION_PROBE = String.raw`
const fs = require('fs'), dns = require('dns');
const canWrite = p => { try { fs.writeFileSync(p, 'x'); fs.unlinkSync(p); return true; } catch { return false; } };
const out = {
  uid: process.getuid(), gid: process.getgid(),
  env: Object.keys(process.env).sort(),
  dockerSocket: fs.existsSync('/var/run/docker.sock'),
  // Only the job workspace may come from the host; no home, .ssh, kubeconfig or sockets.
  extraMounts: fs.readFileSync('/proc/mounts', 'utf8').split('\n').map(l => l.split(' ')[1]).filter(Boolean)
    .filter(t => !/^\/(proc|sys|dev)(\/|$)/.test(t))
    .filter(t => !['/', '/workspace', '/tmp', '/etc/hosts', '/etc/hostname', '/etc/resolv.conf'].includes(t)),
  sshKeys: ['/root/.ssh', '/home/node/.ssh', '/tmp/.ssh'].filter(p => fs.existsSync(p)),
  rootWritable: canWrite('/etc/chaski-probe'),
  workspaceWritable: canWrite('/workspace/src/.chaski-probe'),
  sources: fs.existsSync('/workspace/src/package.json'),
  cpus: require('os').cpus().length,
};
dns.lookup('github.com', error => { out.network = error ? 'BLOCKED' : 'OPEN'; console.log(JSON.stringify(out)); });
`;

export function evaluateProbe(stdout) {
  let probe;
  try {
    probe = JSON.parse(stdout.trim().split('\n').pop());
  } catch {
    return { outcome: 'ERROR', reason: 'PROBE_UNPARSEABLE' };
  }
  const leaked = probe.env.filter(isSecretName);
  const checks = {
    nonRoot: probe.uid !== 0,
    noDockerSocket: probe.dockerSocket === false,
    onlyWorkspaceMounted: probe.extraMounts.length === 0 && probe.sshKeys.length === 0,
    readOnlyRoot: probe.rootWritable === false,
    networkBlocked: probe.network === 'BLOCKED',
    noSecretEnv: leaked.length === 0,
    sourcesPresent: probe.sources === true,
  };
  const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  return {
    outcome: failed.length === 0 ? 'SUCCEEDED' : 'ERROR',
    reason: failed.length === 0 ? 'ISOLATION_VERIFIED' : `ISOLATION_BREACH:${failed.join(',')}`,
    checks,
    probe: { ...probe, env: probe.env },
  };
}
