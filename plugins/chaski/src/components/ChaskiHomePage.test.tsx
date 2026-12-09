import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
        title: 'Delivery Metrics',
        definitionVersion: 'chaski-metrics-v1',
        caveat: 'Local platform',
        windowDays: 7,
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        metrics: {
          deploymentFrequency: {
            status: 'NO_DATA',
            value: null,
            count: 0,
            unit: 'deploys/day',
          },
          leadTime: {
            status: 'NO_DATA',
            value: null,
            sampleSize: 0,
            unit: 'min',
          },
          changeFailureRate: {
            status: 'NO_DATA',
            value: null,
            failedCount: 0,
            eligibleCount: 0,
            provisional: false,
            unit: '%',
          },
          recoveryTime: {
            status: 'NO_DATA',
            value: null,
            recoveredCount: 0,
            openIncidents: [],
            unit: 'min',
          },
        },
        auxiliary: {
          note: 'Auxiliary',
          pipelineMedianSeconds: null,
          fixRequested: 0,
          fixVerified: 0,
          provisionsCompleted: 0,
        },
        records: { deployments: [] },
      }),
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
        devHealth: {
          status: 'available',
          incidents: [
            {
              id: 'test',
              sha: 'a'.repeat(40),
              commit: 'b'.repeat(40),
              state: 'RECOVERED',
              detectedAt: 1796431425092,
              recoveryMs: 14463,
            },
          ],
        },
      }),
    ),
  );
  registerMswTestHooks(server);

  it('shows platform status and switches cleanly between workspace tabs', async () => {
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

    expect(await screen.findByText('Available')).toBeInTheDocument();
    expect(screen.getByText('local')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Published Repositories' }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('tab', { name: 'Activity & Deployments' }),
    );
    expect(await screen.findByText('Recovered')).toBeInTheDocument();
    expect(screen.getByText(/Recovered in 14\.5 s/)).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Published Repositories' }),
    ).not.toBeInTheDocument();
  });

  it('shows a useful error instead of substituting sample data', async () => {
    server.use(
      http.get('*/api/chaski/capabilities', () =>
        HttpResponse.json({}, { status: 503 }),
      ),
    );

    await renderInTestApp(<ChaskiHomePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach the Chaski backend',
    );
  });
});
