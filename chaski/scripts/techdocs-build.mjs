import { loadEnvFile, requiredEnvironmentProblems } from './common.mjs';

loadEnvFile({ required: true });
const problems = requiredEnvironmentProblems();
if (problems.length) {
  console.error(`TechDocs detenido: ${problems.join(' ')}`);
  process.exit(1);
}

const backendUrl = `http://127.0.0.1:${process.env.CHASKI_BACKEND_PORT}`;
const timeout = AbortSignal.timeout(180_000);

try {
  const guestResponse = await fetch(`${backendUrl}/api/auth/guest/refresh`, {
    signal: timeout,
  });
  if (!guestResponse.ok) throw new Error('No se obtuvo identidad guest local.');
  const guest = await guestResponse.json();
  const headers = {
    authorization: `Bearer ${guest.backstageIdentity.token}`,
  };

  const syncResponse = await fetch(
    `${backendUrl}/api/techdocs/sync/default/component/chaski-portal`,
    { headers, signal: timeout },
  );
  if (!syncResponse.ok || !syncResponse.body) {
    throw new Error(`TechDocs sync respondió HTTP ${syncResponse.status}.`);
  }

  const reader = syncResponse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let built = false;

  while (!built) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const eventText of events) {
      const event = eventText.match(/^event: (.+)$/m)?.[1];
      const data = eventText.match(/^data: (.+)$/m)?.[1];
      if (event === 'error') {
        throw new Error(
          'El backend reportó un error al generar TechDocs; revisa sus logs.',
        );
      }
      if (event === 'finish') {
        const result = JSON.parse(data);
        if (result.updated !== true) {
          throw new Error('TechDocs terminó sin actualizar el sitio.');
        }
        built = true;
      }
    }
  }

  if (!built)
    throw new Error('La transmisión TechDocs terminó antes del evento final.');

  const documentResponse = await fetch(
    `${backendUrl}/api/techdocs/static/docs/default/component/chaski-portal/index.html`,
    { headers, signal: timeout },
  );
  const document = await documentResponse.text();
  if (!documentResponse.ok || !document.includes('Chaski')) {
    throw new Error(
      'La documentación generada no se pudo leer desde el publicador local.',
    );
  }

  console.log('[OK] TechDocs construido y leído desde el publicador local.');
} catch (error) {
  console.error(`TechDocs no completó: ${error.message}`);
  process.exitCode = 1;
}
