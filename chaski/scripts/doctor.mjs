import fs from 'node:fs';
import path from 'node:path';
import {
  composeFile,
  chaskiPostgresHealthy,
  composeProject,
  envFile,
  loadEnvFile,
  nodeSatisfiesEngine,
  portAvailable,
  readEnvFile,
  rootDir,
  run,
  validPort,
  yarnFile,
} from './common.mjs';

const profileArg = process.argv.find(arg => arg.startsWith('--profile='));
const profile = profileArg?.split('=', 2)[1] ?? 'base';
if (!['base', 'infra'].includes(profile)) {
  console.error('Uso: chaski:doctor [--profile=base|infra]');
  process.exit(2);
}

let envValues = {};
let envParseError;
try {
  loadEnvFile();
  envValues = readEnvFile();
} catch (error) {
  envParseError = error.message;
}
const exampleValues = readEnvFile(path.join(rootDir, '.env.example'));

const checks = [];
const add = (name, ok, detail, optional = false) => {
  checks.push({ name, status: ok ? 'OK' : optional ? 'OPCIONAL' : 'FALTA', detail, required: !optional });
};
const commandVersion = (command, args) => {
  const result = run(command, args);
  return result.status === 0 ? (result.stdout ?? '').trim().split(/\r?\n/)[0] : undefined;
};
const hasCommand = command => Boolean(commandVersion(command, ['--version']));

const dockerVersion = commandVersion('docker', ['info', '--format', '{{.ServerVersion}}']);
add('Docker daemon', Boolean(dockerVersion), dockerVersion ? `disponible (${dockerVersion})` : 'no responde; inicia Docker Desktop');
const composeVersion = commandVersion('docker', ['compose', 'version', '--short']);
add('Docker Compose', Boolean(composeVersion), composeVersion ?? 'no está disponible');
add('Compose Chaski', fs.existsSync(composeFile), 'chaski/infra/compose.yaml');
add('Configuración Chaski', fs.existsSync(path.join(rootDir, 'app-config.chaski.yaml')), 'app-config.chaski.yaml');
add('Configuración frontend', fs.existsSync(path.join(rootDir, 'app-config.frontend.chaski.yaml')), 'app-config.frontend.chaski.yaml');

if (envParseError) {
  add('.env', false, envParseError);
} else if (!fs.existsSync(envFile)) {
  add('.env', false, 'copia .env.example a .env y cambia la contraseña de ejemplo');
} else {
  const requiredNames = [
    'CHASKI_MODE', 'CHASKI_ENV', 'CHASKI_FRONTEND_PORT', 'CHASKI_BACKEND_PORT',
    'POSTGRES_HOST', 'POSTGRES_PORT', 'POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD',
  ];
  const missing = requiredNames.filter(name => !(process.env[name] ?? envValues[name])?.trim());
  const placeholder = (process.env.POSTGRES_PASSWORD ?? envValues.POSTGRES_PASSWORD) === 'replace-me-before-start';
  const validPorts = ['CHASKI_FRONTEND_PORT', 'CHASKI_BACKEND_PORT', 'POSTGRES_PORT'].every(name => validPort(process.env[name] ?? envValues[name]));
  const problems = [...missing.map(name => `falta ${name}`)];
  if (placeholder) problems.push('POSTGRES_PASSWORD aún tiene el marcador de ejemplo');
  if (!validPorts) problems.push('hay un puerto inválido');
  add('.env', problems.length === 0, problems.join('; ') || 'variables requeridas presentes; valores ocultos');
}

if (profile === 'base') {
  const rootPackage = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const engine = rootPackage.engines?.node ?? '';
  const nodeVersion = process.version;
  add('Node.js', nodeSatisfiesEngine(nodeVersion, engine), `${nodeVersion}; requerido ${engine}`);

  const yarnExpected = rootPackage.packageManager?.match(/^yarn@(.+)$/)?.[1];
  const yarnResult = run(process.execPath, [yarnFile, '--version']);
  const yarnActual = yarnResult.status === 0 ? yarnResult.stdout.trim() : undefined;
  add('Yarn fijado', Boolean(yarnExpected && yarnActual === yarnExpected), yarnActual ? `${yarnActual}; esperado ${yarnExpected}` : 'no se pudo ejecutar el release del repositorio');

  const dependenciesInstalled = fs.existsSync(path.join(rootDir, 'node_modules/@backstage/cli'));
  add('Dependencias', dependenciesInstalled, dependenciesInstalled ? 'node_modules/@backstage/cli presente' : 'instala con Yarn fijado y --immutable');
}

const configValues = { ...exampleValues, ...envValues };
for (const key of ['POSTGRES_PORT', 'CHASKI_BACKEND_PORT', 'CHASKI_FRONTEND_PORT']) {
  if (process.env[key] !== undefined) configValues[key] = process.env[key];
}
const portChecks = profile === 'infra'
  ? [['PostgreSQL', 'POSTGRES_PORT']]
  : [['PostgreSQL', 'POSTGRES_PORT'], ['Backend', 'CHASKI_BACKEND_PORT'], ['Frontend', 'CHASKI_FRONTEND_PORT']];
if (portChecks.every(([, key]) => validPort(configValues[key]))) {
  for (const [name, key] of portChecks) {
    const port = Number(configValues[key]);
    const healthyPostgres = name === 'PostgreSQL' && fs.existsSync(envFile) && chaskiPostgresHealthy();
    const free = healthyPostgres || await portAvailable(port);
    const detail = healthyPostgres
      ? `perfil ${composeProject} saludable en 127.0.0.1`
      : free ? 'disponible en 127.0.0.1' : 'ocupado; elige otro valor en .env';
    add(`Puerto ${name} ${port}`, free, detail);
  }
} else {
  add('Puertos del perfil', false, 'define puertos válidos en .env');
}

add('kind', hasCommand('kind'), 'opcional hasta H08', true);
add('Helm', hasCommand('helm'), 'opcional hasta H08', true);

console.log(`Chaski Doctor · perfil ${profile}`);
for (const check of checks) console.log(`[${check.status}] ${check.name}: ${check.detail}`);
const failures = checks.filter(check => check.required && check.status !== 'OK');
console.log(failures.length ? `\nFaltan ${failures.length} requisito(s) del perfil ${profile}.` : '\nRequisitos del perfil satisfechos.');
process.exitCode = failures.length ? 1 : 0;
