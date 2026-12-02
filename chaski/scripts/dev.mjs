import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import {
  loadEnvFile,
  nodeSatisfiesEngine,
  postgresReachable,
  requiredEnvironmentProblems,
  rootDir,
  yarnFile,
} from './common.mjs';

const children = [];
let stopping = false;
let exitCode = 0;

function stop(code) {
  if (stopping) return;
  stopping = true;
  exitCode = code;
  for (const child of children) {
    if (child.exitCode !== null || child.killed) continue;
    if (process.platform === 'win32' && child.pid) {
      // Yarn and Backstage CLI add child processes; stop their whole owned tree.
      spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      child.kill('SIGTERM');
    }
  }
  if (children.every(child => child.exitCode !== null)) process.exit(exitCode);
}

try {
  loadEnvFile({ required: process.env.CHASKI_CONTAINER !== '1' });
  const environmentProblems = requiredEnvironmentProblems();
  if (environmentProblems.length)
    throw new Error(environmentProblems.join('\n'));

  const packageJson = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'),
  );
  if (!nodeSatisfiesEngine(process.version, packageJson.engines.node)) {
    throw new Error(
      `Node ${process.version} no cumple engines (${packageJson.engines.node}). Para ejecutar sin Node del host: docker compose --env-file .env up -d --build`,
    );
  }
  if (!fs.existsSync(path.join(rootDir, 'node_modules/@backstage/cli'))) {
    throw new Error(
      'Faltan dependencias. Ejecuta primero la instalación Yarn documentada.',
    );
  }
  if (
    !(await postgresReachable(
      Number(process.env.POSTGRES_PORT),
      process.env.POSTGRES_HOST || '127.0.0.1',
    ))
  ) {
    throw new Error(
      'PostgreSQL no responde. Ejecuta primero yarn chaski:infra:up.',
    );
  }
  if (!fs.existsSync(yarnFile))
    throw new Error('No se encontró el Yarn fijado en .yarn/releases.');

  // The Backstage dev server opens the default browser on every start; repeated
  // restarts piled up tabs. Opt in with CHASKI_OPEN_BROWSER=1.
  const frontendEnv = {
    ...process.env,
    ...(process.env.CHASKI_OPEN_BROWSER === '1' ? {} : { BROWSER: 'none' }),
  };
  for (const name of Object.keys(frontendEnv)) {
    if (
      name.startsWith('POSTGRES_') ||
      /^CHASKI_(RUNNER|WEBHOOK)_/i.test(name) ||
      /(?:TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|(?:API|ACCESS|PRIVATE)_KEY|PAT)$/i.test(
        name,
      )
    ) {
      delete frontendEnv[name];
    }
  }

  const launch = (workspace, configFile, env) => {
    const args = [
      yarnFile,
      'workspace',
      workspace,
      'start',
      '--config',
      path.join(rootDir, 'app-config.yaml'),
      '--config',
      path.join(rootDir, configFile),
    ];
    const child = spawn(process.execPath, args, {
      cwd: rootDir,
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
    children.push(child);
    child.once('error', error => {
      console.error(
        `No se pudo iniciar el workspace ${workspace}: ${error.message}`,
      );
      stop(1);
    });
    child.once('exit', (code, signal) => {
      if (!stopping) {
        if (signal)
          console.error(`El workspace ${workspace} terminó por ${signal}.`);
        stop(code ?? 1);
      }
    });
  };

  process.on('SIGINT', () => stop(130));
  process.on('SIGTERM', () => stop(143));
  launch('backend', 'app-config.chaski.yaml', process.env);
  launch('app', 'app-config.frontend.chaski.yaml', frontendEnv);
  console.log(
    'Chaski inicia backend y frontend con variables de secretos separadas.',
  );
} catch (error) {
  console.error(`No se inició Chaski: ${error.message}`);
  process.exitCode = 1;
}

if (stopping) process.exit(exitCode);
