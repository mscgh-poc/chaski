import { startTestBackend } from '@backstage/backend-test-utils';
import request from 'supertest';
import { chaskiPlugin } from './plugin';

describe('Chaski backend plugin', () => {
  it('runs its migration and exposes unauthenticated read-only health and capabilities', async () => {
    const backend = await startTestBackend({ features: [chaskiPlugin] });
    try {
      const health = await request(backend.server)
        .get('/api/chaski/health')
        .expect(200, {
          service: 'chaski',
          status: 'ok',
          checks: { database: 'ok' },
        });
      const capabilities = await request(backend.server)
        .get('/api/chaski/capabilities')
        .expect(200, {
          service: 'chaski',
          mode: 'local',
          database: 'ready',
          status: 'ready',
        });
      expect(health.body.checks.database).toBe('ok');
      expect(capabilities.body.status).toBe('ready');
    } finally {
      await backend.stop();
    }
  });
});
