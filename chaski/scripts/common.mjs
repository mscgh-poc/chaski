import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const envFile = path.join(rootDir, '.env');
export const composeFile = path.join(rootDir, 'chaski/infra/compose.yaml');
export const yarnFile = path.join(rootDir, '.yarn/releases/yarn-4.13.0.cjs');
export const composeProject = 'chaski-local';

export function readEnvFile(file = envFile) {
  if (!fs.existsSync(file)) return {};

  const values = {};
  const contents = fs.readFileSync(file, 'utf8');
  for (const [index, rawLine] of contents.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) throw new Error(`Formato inválido en .env, línea ${index + 1}.`);

    const [, key] = match;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (Object.hasOwn(values, key)) {
      throw new Error(`Variable duplicada en .env: ${key}.`);
    }
    values[key] = value;
  }
  return values;
}

export function loadEnvFile({ required = false } = {}) {
  if (required && !fs.existsSync(envFile)) {
    throw new Error('Falta .env. Copia .env.example a .env y cambia la contraseña de ejemplo.');
  }

  const fileValues = readEnvFile();
  for (const [key, value] of Object.entries(fileValues)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
  return { fileValues, exists: fs.existsSync(envFile) };
}

export function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: rootDir,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15_000,
    ...options,
  });
}

export function requiredEnvironmentProblems() {
  const problems = [];
  for (const key of [
    'CHASKI_MODE', 'CHASKI_ENV', 'CHASKI_FRONTEND_PORT', 'CHASKI_BACKEND_PORT',
    'POSTGRES_HOST', 'POSTGRES_PORT', 'POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD',
  ]) {
    if (!process.env[key]?.trim()) problems.push(`Falta ${key}.`);
  }
  if (process.env.POSTGRES_PASSWORD === 'replace-me-before-start') {
    problems.push('POSTGRES_PASSWORD todavía contiene el marcador de .env.example.');
  }
  for (const key of ['CHASKI_FRONTEND_PORT', 'CHASKI_BACKEND_PORT', 'POSTGRES_PORT']) {
    if (process.env[key] && !validPort(process.env[key])) {
      problems.push(`${key} debe ser un puerto entre 1 y 65535.`);
    }
  }
  return problems;
}

export function validPort(value) {
  if (!/^\d+$/.test(String(value))) return false;
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function portAvailable(port, host = '127.0.0.1') {
  return new Promise(resolve => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen(port, host, () => server.close(() => resolve(true)));
  });
}

export function postgresReachable(port, host = '127.0.0.1') {
  return new Promise(resolve => {
    const socket = net.createConnection({ port, host, timeout: 1200 });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

export function chaskiPostgresHealthy() {
  const result = run('docker', [
    'compose', '--project-name', composeProject,
    '--env-file', envFile,
    '--file', composeFile,
    'ps', '--format', 'json',
  ]);
  if (result.status !== 0) return false;
  return result.stdout.split(/\r?\n/).some(line => {
    try {
      const service = JSON.parse(line);
      return service.Service === 'postgres' && service.State === 'running' && service.Health === 'healthy';
    } catch {
      return false;
    }
  });
}

export function nodeSatisfiesEngine(version, engine) {
  const actual = version.replace(/^v/, '').split(/[+-]/, 1)[0].split('.').map(Number);
  if (actual.length !== 3 || actual.some(part => !Number.isInteger(part))) return false;

  return engine.split('||').some(range => {
    const match = range.trim().match(/^\^(\d+)\.(\d+)\.(\d+)$/);
    if (!match) return false;
    const minimum = match.slice(1).map(Number);
    if (actual[0] !== minimum[0]) return false;
    for (let index = 1; index < 3; index += 1) {
      if (actual[index] > minimum[index]) return true;
      if (actual[index] < minimum[index]) return false;
    }
    return true;
  });
}


/**
 * Target of the GitHub demo scripts. Defaults keep the historical S009 demo;
 * `--name=chaski-demo-x --key=clave --evidence=Carpeta` select another public demo.
 */
export function demoTarget(argv = process.argv.slice(2)) {
  const option = name =>
    argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const target = {
    name: option('name') ?? 'chaski-demo-items-free',
    key: option('key') ?? 'h04-free-bootstrap-v1',
    evidence: option('evidence') ?? 'H04-free',
  };
  if (!/^chaski-demo-[a-z0-9-]{1,50}$/.test(target.name))
    throw new Error('--name debe comenzar por chaski-demo- (minúsculas, números, guiones).');
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(target.key))
    throw new Error('--key debe tener 8–128 letras, números, guiones o guiones bajos.');
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(target.evidence))
    throw new Error('--evidence debe ser un nombre de carpeta simple.');
  target.evidenceDir = path.join(rootDir, 'chaski/evidence/dev-sessions', target.evidence);
  return target;
}
