import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  registerMswTestHooks,
  renderInTestApp,
} from '@backstage/frontend-test-utils';
import { ChaskiHomePage } from './ChaskiHomePage';

describe('ChaskiHomePage', () => {
  const server = setupServer(
    http.get('*/api/chaski/metrics', () =>
      HttpResponse.json({
        title: 'Métricas de entrega del laboratorio',
        definitionVersion: 'chaski-metrics-v1',
        caveat: 'Laboratorio local',
        windowDays: 7,
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        metrics: {
          deploymentFrequency: { status: 'NO_DATA', value: null, count: 0, unit: 'despliegues/día' },
          leadTime: { status: 'NO_DATA', value: null, sampleSize: 0, unit: 'minutos' },
          changeFailureRate: { status: 'NO_DATA', value: null, failedCount: 0, eligibleCount: 0, provisional: false, unit: '%' },
          recoveryTime: { status: 'NO_DATA', value: null, recoveredCount: 0, openIncidents: [], unit: 'minutos' },
        },
        auxiliary: { note: 'Auxiliares', pipelineMedianSeconds: null, fixRequested: 0, fixVerified: 0, provisionsCompleted: 0 },
        records: { deployments: [] },
      }),
    ),
    http.get('*/api/chaski/delivery-demos', () => HttpResponse.json({ items: [] })),
    http.get('*/api/chaski/simulations', () =>
      HttpResponse.json({ items: [] }),
    ),
    http.get('*/api/chaski/evidence/runs', () =>
      HttpResponse.json({ items: [] }),
    ),
    http.get('*/api/chaski/repositories', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('*/api/chaski/engine', () =>
      HttpResponse.json({
        events: [],
        jobs: [],
        cursors: [],
        deliveries: [],
        canRetry: false,
        devHealth: { status: 'available', incidents: [{
          id: 'test', sha: 'a'.repeat(40), commit: 'b'.repeat(40),
          state: 'RECOVERED', detectedAt: 1796431425092, recoveryMs: 14463,
        }] },
      }),
    ),
  );
  registerMswTestHooks(server);

  it('shows capability data returned by the backend', async () => {
    server.use(
      http.get('*/api/chaski/capabilities', () =>
        HttpResponse.json({
          service: 'chaski',
          mode: 'local',
          database: 'ready',
          status: 'ready',
        }),
      ),
    );

    await renderInTestApp(<ChaskiHomePage />);

    expect(await screen.findByText('Disponible')).toBeInTheDocument();
    expect(screen.getByText('local')).toBeInTheDocument();
    expect(await screen.findByText('Recuperado')).toBeInTheDocument();
    expect(screen.getByText(/Recuperación en 14[,.]5 s/)).toBeInTheDocument();
  });

  it('shows a useful error instead of substituting sample data', async () => {
    server.use(
      http.get('*/api/chaski/capabilities', () =>
        HttpResponse.json({}, { status: 503 }),
      ),
    );

    await renderInTestApp(<ChaskiHomePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo consultar el backend de Chaski',
    );
  });
});
