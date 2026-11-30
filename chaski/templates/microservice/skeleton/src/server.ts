import { createApp } from './app.js';
const app = createApp();
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 8080) });
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => { await app.close(); });
}
