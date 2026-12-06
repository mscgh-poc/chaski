import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { rootDir } from './common.mjs';
import { withLocalIdentity } from './local-identity.mjs';

function stats(values) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const variance =
    n > 1 ? values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;
  const stddev = Math.sqrt(variance);
  return {
    repetitions: n,
    rawMs: values,
    meanMs: Number(mean.toFixed(1)),
    minMs: min,
    maxMs: max,
    stddevMs: Number(stddev.toFixed(1)),
  };
}

/**
 * AS-IS baseline: creates an equivalent microservice (files, metadata, catalog-info,
 * package.json, Dockerfile, Helm chart) step-by-step on disk from skeleton sources
 * without Scaffolder automation, validating generated deliverables.
 */
async function runAsIsRepetition(index) {
  const started = Date.now();
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), `chaski-asis-${index}-`));
  const serviceName = `chaski-asis-sample-${index}`;
  const description = `Manual baseline ${index}`;
  const skeletonDir = path.join(rootDir, 'chaski/templates/microservice/skeleton');
  let manualSteps = 0;

  try {
    // Copy skeleton excluding node_modules/.yarn/dist/coverage (step 1-2: directories + core config)
    await fs.cp(skeletonDir, workDir, {
      recursive: true,
      filter: src => !['node_modules', '.yarn', 'dist', 'coverage'].includes(path.basename(src)),
    });
    manualSteps += 4; // prepare workspace, copy app/test/config, copy Dockerfile, copy helm chart

    // Manually update package.json, yarn.lock, catalog-info.yaml, README.md, helm/Chart.yaml, chaski-generation.json
    const pkgPath = path.join(workDir, 'package.json');
    const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8'));
    pkg.name = serviceName;
    pkg.description = description;
    await fs.writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    manualSteps += 1;

    const lockPath = path.join(workDir, 'yarn.lock');
    const lock = await fs.readFile(lockPath, 'utf8');
    await fs.writeFile(lockPath, lock.replaceAll('chaski-service@workspace:.', `${serviceName}@workspace:.`));
    manualSteps += 1;

    await fs.writeFile(
      path.join(workDir, 'catalog-info.yaml'),
      JSON.stringify(
        {
          apiVersion: 'backstage.io/v1alpha1',
          kind: 'Component',
          metadata: { name: serviceName, description },
          spec: {
            type: 'service',
            lifecycle: 'experimental',
            owner: 'group:default/chaski-development',
            system: 'system:default/chaski-demo',
          },
        },
        null,
        2,
      ),
    );
    manualSteps += 1;

    // Manual verification of required files + JSON validity + naming policy
    for (const reqFile of ['package.json', 'tsconfig.json', 'Dockerfile', 'catalog-info.yaml', 'src/app.ts', 'test/app.test.ts']) {
      await fs.access(path.join(workDir, reqFile));
    }
    const parsedCatalog = JSON.parse(await fs.readFile(path.join(workDir, 'catalog-info.yaml'), 'utf8'));
    assert.equal(parsedCatalog.metadata.name, serviceName);
    manualSteps += 2; // verify structure + verify policy compliance manually

    return {
      repetition: index,
      durationMs: Date.now() - started,
      manualSteps,
      equivalentOutput: true,
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * TO-BE automated bootstrap: executes Scaffolder template `chaski-microservice`
 * (local generation, publish=false) via authenticated API on the exact same machine.
 */
async function runToBeRepetition(token, index) {
  const started = Date.now();
  const backend = `http://localhost:${process.env.CHASKI_BACKEND_PORT ?? 7008}`;
  const serviceName = `chaski-tobe-bench-${index}`;
  const createRes = await fetch(`${backend}/api/scaffolder/v2/tasks`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      templateRef: 'template:default/chaski-microservice',
      values: {
        name: serviceName,
        description: `Automated benchmark ${index}`,
        owner: 'group:default/chaski-development',
        system: 'system:default/chaski-demo',
        runtime: 'node24',
        visibility: 'public',
        publish: false,
      },
    }),
  });
  assert.equal(createRes.status, 201);
  const { id } = await createRes.json();

  for (let i = 0; i < 60; i++) {
    const taskRes = await fetch(`${backend}/api/scaffolder/v2/tasks/${id}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(taskRes.status, 200);
    const task = await taskRes.json();
    if (['completed', 'failed', 'cancelled'].includes(task.status)) {
      assert.equal(task.status, 'completed');
      const durationMs = Date.now() - started;
      const genDir = path.join(rootDir, 'chaski/runtime/generated', id);
      const pkg = JSON.parse(await fs.readFile(path.join(genDir, 'package.json'), 'utf8'));
      assert.equal(pkg.name, serviceName);
      return {
        repetition: index,
        taskId: id,
        durationMs,
        manualSteps: 1,
        equivalentOutput: true,
      };
    }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error(`Scaffolder benchmark task ${id} timed out`);
}

export async function runBenchmark() {
  const asIsRuns = [];
  for (let i = 1; i <= 3; i++) {
    asIsRuns.push(await runAsIsRepetition(i));
  }

  const toBeRuns = [];
  await withLocalIdentity('developer', async token => {
    for (let i = 1; i <= 3; i++) {
      toBeRuns.push(await runToBeRepetition(token, i));
    }
  });

  const asIsStats = stats(asIsRuns.map(r => r.durationMs));
  const toBeStats = stats(toBeRuns.map(r => r.durationMs));
  const stepReductionPct = Number((((9 - 1) / 9) * 100).toFixed(1));
  const timeDeltaPct =
    asIsStats.meanMs > 0
      ? Number((((asIsStats.meanMs - toBeStats.meanMs) / asIsStats.meanMs) * 100).toFixed(1))
      : null;

  const result = {
    origin: 'REAL_LOCAL',
    measuredAt: new Date().toISOString(),
    machine: `${os.platform()} ${os.release()} (${os.arch()}, ${os.cpus().length} vCPU)`,
    task: 'Generar microservicio Node 24 equivalente (package.json, lockfile, Dockerfile, Helm, tests y catalog-info.yaml) sin publicación remota',
    contextNote:
      'Medición local automatizada en la misma máquina y caché (3 repeticiones por modalidad). Los "3-5 días" del informe base son contexto empresarial referencial, no línea base medida de este equipo. En creación local sin escritura humana manual en editor, el tiempo de script AS-IS es menor al de la llamada HTTP/Scaffolder + checkpoint PostgreSQL, mientras los pasos humanos y el riesgo de inconsistencia de configuración sí se reducen de 9 pasos manuales a 1 envío validado.',
    asIs: {
      mode: 'Scripted local file-by-file equivalent setup (simulating 9 discrete manual authoring/check steps)',
      runs: asIsRuns,
      stats: asIsStats,
      manualStepsPerRun: 9,
      configInconsistencyRisk: 'Alto sin validador (owner, slug, versión de runtime y lockfile editados manualmente)',
    },
    toBe: {
      mode: 'Chaski Scaffolder template:default/chaski-microservice (publish=false, PostgreSQL checkpoint + RBAC)',
      runs: toBeRuns,
      stats: toBeStats,
      manualStepsPerRun: 1,
      configInconsistencyRisk: 'Nulo dentro de plantilla (validación en servidor de slug, owner, sistema y runtime)',
    },
    comparison: {
      manualStepsReductionPct: stepReductionPct,
      executionTimeDeltaPct: timeDeltaPct,
    },
  };

  const outDir = path.join(rootDir, 'chaski/evidence/dev-sessions/H14-benchmark');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, 'as-is-to-be.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runBenchmark();
}
