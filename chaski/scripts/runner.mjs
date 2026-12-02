import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { envFile, readEnvFile, rootDir } from './common.mjs';

// Starts the local Chaski runner as its own process (H06.1).
//   node chaski/scripts/runner.mjs --setup   generate the runner token in .env (once)
//   node chaski/scripts/runner.mjs [--once]  run the runner (Ctrl+C to stop)
// The runner receives only its own token and backend URL: never the GitHub PAT,
// database or identity secrets. Restart the backend after --setup.
const values = readEnvFile();

if (process.argv.includes('--setup')) {
  const lines = fs.readFileSync(envFile, 'utf8').replace(/\r?\n$/, '').split(/\r?\n/);
  const set = (key, value) => {
    if (lines.some(l => l.startsWith(`${key}=`))) return false;
    lines.push(`${key}=${value}`);
    return true;
  };
  const created = set('APP_CONFIG_chaski_runner_token', crypto.randomBytes(32).toString('base64url'));
  set('APP_CONFIG_chaski_runner_enabled', 'true');
  fs.writeFileSync(envFile, `${lines.join('\n')}\n`, { mode: 0o600 });
  console.log(
    created
      ? 'Token del runner generado en .env (no se muestra). Reinicia el backend con chaski:dev.'
      : 'El token del runner ya existía; no se cambió.',
  );
  process.exit(0);
}

const token = values.APP_CONFIG_chaski_runner_token;
if (!token) {
  console.error('Falta el token del runner. Ejecuta: node chaski/scripts/runner.mjs --setup');
  process.exit(1);
}
const keep = ['PATH', 'Path', 'SYSTEMROOT', 'SystemRoot', 'WINDIR', 'COMSPEC', 'ComSpec', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'ProgramData', 'ProgramFiles', 'PROGRAMFILES',
  'ProgramW6432', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'OS', 'PATHEXT', 'HOMEDRIVE', 'HOMEPATH'];
const env = Object.fromEntries(keep.filter(k => process.env[k] !== undefined).map(k => [k, process.env[k]]));
Object.assign(env, {
  CHASKI_RUNNER_TOKEN: token,
  CHASKI_BACKEND_URL: `http://127.0.0.1:${values.CHASKI_BACKEND_PORT ?? 7008}`,
  CHASKI_RUNNER_ID: process.env.CHASKI_RUNNER_ID ?? 'runner-local-1',
  CHASKI_RUNNER_OWNER: values.APP_CONFIG_chaski_github_owner ?? 'mscgh-poc',
  ...(process.env.CHASKI_RUNNER_KEEP === '1' ? { CHASKI_RUNNER_KEEP: '1' } : {}),
});
const child = spawn(
  process.execPath,
  [path.join(rootDir, 'packages/chaski-runner/src/main.mjs'), ...process.argv.slice(2)],
  { env, stdio: 'inherit', windowsHide: true },
);
child.on('exit', code => process.exit(code ?? 1));
process.on('SIGINT', () => child.kill('SIGINT'));
