import fs from 'node:fs';
import { composeFile, composeProject, loadEnvFile, requiredEnvironmentProblems, rootDir, run } from './common.mjs';

try {
  loadEnvFile({ required: true });
  const problems = requiredEnvironmentProblems();
  if (problems.length) throw new Error(problems.join('\n'));
  if (!fs.existsSync(composeFile)) throw new Error('No existe chaski/infra/compose.yaml.');

  const result = run('docker', [
    'compose', '--project-name', composeProject,
    '--env-file', `${rootDir}/.env`,
    '--file', composeFile,
    'up', '--detach', '--wait', '--wait-timeout', '90',
  ], { timeout: 120_000, stdio: 'inherit' });
  if (result.error) throw new Error(`No se pudo ejecutar Docker Compose: ${result.error.message}`);
  if (result.status !== 0) process.exitCode = result.status ?? 1;
  else console.log('PostgreSQL Chaski está saludable; el volumen persistente se conservó.');
} catch (error) {
  console.error(`No se inició la infraestructura Chaski: ${error.message}`);
  process.exitCode = 1;
}
