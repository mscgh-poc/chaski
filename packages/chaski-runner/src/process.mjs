import { spawn } from 'node:child_process';

/**
 * Runs a host command with argument arrays (never a shell string), a sanitized
 * environment, captured output and a hard timeout.
 */
// Only these host tools are ever launched; arguments are plain strings (no shell).
const ALLOWED_COMMANDS = new Set(['docker', 'git']);

export function runCommand(command, args, { env, cwd, timeoutMs = 120000, onTimeout } = {}) {
  if (!ALLOWED_COMMANDS.has(command)) throw new Error(`Comando no permitido: ${command}`);
  if (!Array.isArray(args) || args.some(a => typeof a !== 'string' || a.includes('\0')))
    throw new Error('Argumentos de comando inválidos.');
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn(command, args, { env, cwd, shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const cap = (current, chunk) => (current.length > 256 * 1024 ? current : current + chunk);
    child.stdout.on('data', c => (stdout = cap(stdout, c.toString())));
    child.stderr.on('data', c => (stderr = cap(stderr, c.toString())));
    const timer = setTimeout(async () => {
      timedOut = true;
      if (onTimeout) await onTimeout().catch(() => undefined);
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('error', error => {
      clearTimeout(timer);
      resolve({ exitCode: null, stdout, stderr: `${stderr}${error.message}`, timedOut, durationMs: Date.now() - started });
    });
    child.on('close', exitCode => {
      clearTimeout(timer);
      resolve({ exitCode, stdout, stderr, timedOut, durationMs: Date.now() - started });
    });
  });
}
