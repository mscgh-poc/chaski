// Isolation rules shared by every container the runner starts (H06.1).

/** Pinned image (same base as the generated service Dockerfile). */
export const DEFAULT_IMAGE =
  'node:24.22.0-alpine@sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f';

const SECRET_NAME =
  /(TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|PRIVATE_KEY|API_KEY|ACCESS_KEY|_PAT)$|^(APP_CONFIG_|GITHUB_|GH_|CHASKI_|POSTGRES_|KEYCLOAK_|AUTH_|AWS_|AZURE_|KUBECONFIG$|SSH_AUTH_SOCK$|DOCKER_HOST$)/i;

/**
 * Environment for host tools (docker/git) launched by the runner: keeps what the
 * OS needs and drops every platform secret, including the runner's own token.
 */
export function sanitizedEnv(env = process.env, extra = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || SECRET_NAME.test(key)) continue;
    clean[key] = value;
  }
  return { ...clean, ...extra };
}

/**
 * Docker-safe tag for a job attempt, rebuilt from the backend response with a
 * character whitelist and an integer attempt (never the raw values).
 */
export function jobTag(job) {
  const hex = String(job?.id ?? '').toLowerCase().replace(/[^a-f0-9]/g, '').slice(0, 8);
  const raw = String(job?.attempt ?? '');
  const attempt = /^\d{1,4}$/.test(raw) ? Number(raw) : Number.NaN;
  if (hex.length !== 8 || !Number.isInteger(attempt) || attempt < 1 || attempt > 1000)
    throw new Error('Identificador de job inválido.');
  return `${hex}-${attempt}`;
}

export function isSecretName(name) {
  return SECRET_NAME.test(name);
}

const SHA = /^[a-f0-9]{40}$/;
const CLONE = /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\.git$/;
const UUID = /^[a-f0-9-]{36}$/;

/** Defence in depth: the backend is the authority, but malformed jobs are refused. */
export function validateJob(job, allowedOwner) {
  const problems = [];
  if (!UUID.test(job?.id ?? '')) problems.push('id');
  if (!UUID.test(job?.leaseToken ?? '')) problems.push('leaseToken');
  if (!SHA.test(job?.sha ?? '')) problems.push('sha');
  if (!CLONE.test(job?.repository?.cloneUrl ?? '')) problems.push('cloneUrl');
  if (allowedOwner && job?.repository?.owner !== allowedOwner)
    problems.push('owner');
  if (!['pipeline.pr', 'pipeline.merge'].includes(job?.type)) problems.push('type');
  const limits = job?.limits ?? {};
  for (const key of ['cpus', 'memoryMb', 'pids', 'timeoutSeconds'])
    if (!Number.isFinite(limits[key]) || limits[key] <= 0) problems.push(`limits.${key}`);
  return problems;
}

/**
 * docker run arguments for untrusted service code: no network, no Docker socket,
 * no host home, read-only root, non-root user, dropped capabilities and limits.
 */
export function containerArgs({ name, image, workspace, limits, command, network = 'none', readOnlyMounts = [], env = [] }) {
  if (!/^chaski-job-[a-z0-9-]{8,80}$/.test(name)) throw new Error('Nombre de contenedor inválido.');
  if (!/^chaski-ws-[a-z0-9-]{3,80}$/.test(workspace)) throw new Error('Volumen de workspace inválido.');
  if (!['none', 'bridge'].includes(network)) throw new Error('Red no permitida.');
  for (const variable of env)
    if (!/^[A-Z][A-Z0-9_]*=[^\n]*$/.test(variable) || isSecretName(variable.split('=')[0]))
      throw new Error('Variable de contenedor no permitida.');
  for (const mount of readOnlyMounts)
    if (!mount.target.startsWith('/opt/chaski/')) throw new Error('Montaje no permitido.');
  return [
    'run',
    '--rm',
    '--name', name,
    '--label', 'chaski.runner=job',
    '--network', network,
    '--cpus', String(limits.cpus),
    '--memory', `${limits.memoryMb}m`,
    '--memory-swap', `${limits.memoryMb}m`,
    '--pids-limit', String(limits.pids),
    '--read-only',
    '--tmpfs', '/tmp:rw,exec,nosuid,nodev,size=256m',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--user', '1000:1000',
    '--env', 'HOME=/tmp',
    '--env', 'CI=true',
    ...env.flatMap(v => ['--env', v]),
    '--mount', `type=volume,source=${workspace},target=/workspace`,
    ...readOnlyMounts.flatMap(m => ['--mount', `type=bind,source=${m.source},target=${m.target},readonly`]),
    '--workdir', '/workspace/src',
    image,
    ...command,
  ];
}

const REDACTIONS = [
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /(authorization:\s*bearer\s+)\S+/gi,
];

/** Redact known credential formats and cap size before anything leaves the runner. */
export function redact(text, secrets = [], max = 16 * 1024) {
  let value = String(text ?? '');
  for (const secret of secrets) if (secret && secret.length >= 8) value = value.split(secret).join('[REDACTED]');
  for (const pattern of REDACTIONS) value = value.replace(pattern, (m, p1) => (p1 ? `${p1}[REDACTED]` : '[REDACTED]'));
  return value.length > max ? `${value.slice(0, max)}\n…[truncado ${value.length - max} bytes]` : value;
}
