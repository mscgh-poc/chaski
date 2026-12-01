import fs from 'node:fs/promises';
import path from 'node:path';
import { runCommand } from './process.mjs';
import { sanitizedEnv } from './isolation.mjs';

/**
 * Ephemeral workspace per job attempt with an immutable checkout of the exact SHA.
 * Git runs without the user's global config, credential helpers or hooks: the
 * demo repositories are public and no credential is needed or offered.
 */
export async function prepareWorkspace(root, job) {
  const dir = path.join(root, `${job.id}-${job.attempt}`);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(path.join(dir, 'home'), { recursive: true });
  const emptyConfig = path.join(dir, 'home', 'gitconfig');
  await fs.writeFile(emptyConfig, '');
  const env = sanitizedEnv(process.env, {
    HOME: path.join(dir, 'home'),
    USERPROFILE: path.join(dir, 'home'),
    GIT_CONFIG_GLOBAL: emptyConfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
  });
  const safety = [
    '-c', 'credential.helper=',
    '-c', 'core.askPass=',
    '-c', 'core.symlinks=false',
    '-c', `core.hooksPath=${path.join(dir, 'home', 'no-hooks')}`,
    '-c', 'protocol.allow=never',
    '-c', 'protocol.https.allow=always',
    '-c', 'core.autocrlf=false',
  ];
  const source = path.join(dir, 'src');
  const steps = [];
  const git = async (args, cwd = dir) => {
    const result = await runCommand('git', [...safety, ...args], { env, cwd, timeoutMs: 180000 });
    steps.push({ step: `git ${args[0]}`, exitCode: result.exitCode, durationMs: result.durationMs });
    if (result.exitCode !== 0) {
      const error = new Error(`git ${args[0]} falló (${result.exitCode ?? 'timeout'})`);
      error.code = 'CHECKOUT_FAILED';
      error.steps = steps;
      throw error;
    }
    return result.stdout.trim();
  };
  // Full history (not shallow): H06.3 Gitleaks must cover reachable history.
  // `--` ends option parsing: the URL/path can never be read as a git option.
  await git(['clone', '--no-checkout', '--quiet', '--', job.repository.cloneUrl, source]);
  await git(['checkout', '--quiet', '--detach', job.sha], source);
  const head = await git(['rev-parse', 'HEAD'], source);
  if (head !== job.sha) {
    const error = new Error('El checkout no coincide con el SHA autorizado.');
    error.code = 'SHA_MISMATCH';
    throw error;
  }
  return { dir, source, head, steps };
}

export async function removeWorkspace(dir) {
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 });
}
