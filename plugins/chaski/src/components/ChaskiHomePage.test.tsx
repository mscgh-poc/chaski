import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  registerMswTestHooks,
  renderInTestApp,
} from '@backstage/frontend-test-utils';
import { ChaskiHomePage } from './ChaskiHomePage';

describe('ChaskiHomePage', () => {
  const server = setupServer();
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
