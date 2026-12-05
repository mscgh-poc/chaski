import Fastify from 'fastify';

export function createApp() {
  const app = Fastify({ logger: false, bodyLimit: 16384 });
  app.addHook('onRequest', async (_request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
  });
  const items = new Map<string, { id: string; name: string }>();
  app.get('/health/live', async () => ({ status: 'ok' }));
  app.get('/health/ready', async () => ({ status: 'ready' }));
  app.get('/items', async () => ({ items: [...items.values()] }));
  app.post<{ Body: { id: string; name: string } }>('/items', {
    schema: {
      body: {
        type: 'object', additionalProperties: false, required: ['id', 'name'],
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]{1,40}$' },
          name: { type: 'string', minLength: 1, maxLength: 100 },
        },
      },
    },
  }, async (request, reply) => {
    if (items.has(request.body.id)) return reply.code(409).send({ error: 'Item already exists' });
    const item = { id: request.body.id, name: request.body.name };
    items.set(item.id, item);
    return reply.code(201).send(item);
  });
  return app;
}
