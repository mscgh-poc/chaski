import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { withLocalIdentity } from './local-identity.mjs';
import { demoTarget } from './common.mjs';

const target = demoTarget();

// Explicit real write: authorized public demo repository, repeatable operation key.
await withLocalIdentity('developer', async token => {
  const backend = `http://localhost:${process.env.CHASKI_BACKEND_PORT}`;
  const headers = {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
  };
  const values = {
    name: target.name,
    description: 'Microservicio demo H04',
    owner: 'group:default/chaski-development',
    system: 'system:default/chaski-demo',
    runtime: 'node24',
    visibility: 'public',
    publish: true,
    idempotencyKey: target.key,
  };
  const response = await fetch(`${backend}/api/scaffolder/v2/tasks`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      templateRef: 'template:default/chaski-microservice',
      values,
    }),
  });
  assert.equal(
    response.status,
    201,
    'Scaffolder must accept the authorized task',
  );
  const { id } = await response.json();
  console.log(`Scaffolder task: ${id}`);
  for (let attempt = 0; attempt < 180; attempt++) {
    const result = await fetch(`${backend}/api/scaffolder/v2/tasks/${id}`, {
      headers,
    });
    assert.equal(result.status, 200);
    const task = await result.json();
    if (['completed', 'failed', 'cancelled'].includes(task.status)) {
      console.log(`Task ${task.status}`);
      assert.equal(
        task.status,
        'completed',
        `Revisa la tarea ${id} y su operación persistente`,
      );
      const reserve = await fetch(
        `${backend}/api/chaski/bootstrap/reservations`,
        {
          method: 'POST',
          headers: { ...headers, 'Idempotency-Key': values.idempotencyKey },
          body: JSON.stringify({ name: values.name, groupOwner: values.owner }),
        },
      );
      assert.equal(reserve.status, 200);
      const operation = (await reserve.json()).operation;
      assert.equal(operation.status, 'COMPLETED');
      await fs.mkdir(target.evidenceDir, { recursive: true });
      await fs.writeFile(
        `${target.evidenceDir}/publication.json`,
        JSON.stringify({ taskId: id, ...operation }, null, 2),
      );
      console.log(JSON.stringify(operation, null, 2));
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(
    'La tarea no terminó en 180 segundos; consultar antes de reintentar.',
  );
});
