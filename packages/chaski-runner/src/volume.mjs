import { runCommand } from './process.mjs';
import { sanitizedEnv } from './isolation.mjs';

/**
 * Per-attempt Docker volume holding the workspace: Linux filesystem semantics
 * (exec bits, ownership) and no host path mounted into job containers.
 * Only trusted helper commands (cp/chown) touch it as root; service code runs as 1000.
 */
export function volumeName(job) {
  return `chaski-ws-${job.id.slice(0, 8)}-${job.attempt}`;
}

const env = () => sanitizedEnv(process.env);

async function docker(args, timeoutMs = 120000) {
  const result = await runCommand('docker', args, { env: env(), timeoutMs });
  if (result.exitCode !== 0) {
    const error = new Error(`docker ${args[0]} falló: ${result.stderr.slice(-300)}`);
    error.code = 'WORKSPACE_VOLUME_FAILED';
    throw error;
  }
  return result.stdout.trim();
}

export async function seedVolume(volume, hostSource, image) {
  await removeVolume(volume);
  await docker(['volume', 'create', '--label', 'chaski.runner=workspace', volume]);
  const helper = `${volume}-seed`;
  await runCommand('docker', ['rm', '-f', helper], { env: env() });
  await docker(['create', '--name', helper, '--network', 'none', '--mount', `type=volume,source=${volume},target=/workspace`, image, 'true']);
  try {
    await docker(['cp', `${hostSource}${hostSource.endsWith('/') ? '' : '/'}.`, `${helper}:/workspace/src`], 300000);
  } finally {
    await runCommand('docker', ['rm', '-f', helper], { env: env() });
  }
  // Ownership for the unprivileged job user; trusted command, minimal capabilities.
  await docker([
    'run', '--rm', '--network', 'none', '--read-only', '--cap-drop', 'ALL', '--cap-add', 'CHOWN',
    '--security-opt', 'no-new-privileges', '--mount', `type=volume,source=${volume},target=/workspace`,
    image, 'chown', '-R', '1000:1000', '/workspace',
  ]);
}

/** Copies a path out of the volume (reports) into a trusted host directory. */
export async function copyOut(volume, innerPath, hostTarget, image) {
  const helper = `${volume}-out`;
  await runCommand('docker', ['rm', '-f', helper], { env: env() });
  await docker(['create', '--name', helper, '--network', 'none', '--mount', `type=volume,source=${volume},target=/workspace,readonly`, image, 'true']);
  try {
    const result = await runCommand('docker', ['cp', `${helper}:${innerPath}`, hostTarget], { env: env() });
    return result.exitCode === 0;
  } finally {
    await runCommand('docker', ['rm', '-f', helper], { env: env() });
  }
}

export async function removeVolume(volume) {
  await runCommand('docker', ['volume', 'rm', '-f', volume], { env: env() });
}

/** Empty volume writable by the unprivileged job user (scanner outputs). */
export async function createVolume(volume, image) {
  await removeVolume(volume);
  await docker(['volume', 'create', '--label', 'chaski.runner=output', volume]);
  await docker([
    'run', '--rm', '--network', 'none', '--read-only', '--cap-drop', 'ALL', '--cap-add', 'CHOWN',
    '--security-opt', 'no-new-privileges', '--mount', `type=volume,source=${volume},target=/out`,
    image, 'chown', '1000:1000', '/out',
  ]);
}
