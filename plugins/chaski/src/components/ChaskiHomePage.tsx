import { Progress } from '@backstage/core-components';
import { discoveryApiRef, useApi } from '@backstage/frontend-plugin-api';
import { Header, Container } from '@backstage/ui';
import useAsync from 'react-use/esm/useAsync';

type Capabilities = {
  service: 'chaski';
  mode: string;
  database: 'ready';
  status: 'ready';
};

export const ChaskiHomePage = () => {
  const discoveryApi = useApi(discoveryApiRef);
  const { value, loading, error } = useAsync(async () => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const response = await fetch(`${baseUrl}/capabilities`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as Capabilities;
  }, [discoveryApi]);

  return (
    <>
      <Header title="Chaski" subtitle="Plataforma local de desarrollo" />
      <Container>
        <h2>Estado de la plataforma</h2>
        {loading && <Progress />}
        {error && (
          <p role="alert">
            No se pudo consultar el backend de Chaski. Comprueba que el servicio
            esté iniciado y que PostgreSQL esté disponible.
          </p>
        )}
        {value && (
          <dl>
            <dt>Modo</dt>
            <dd>{value.mode}</dd>
            <dt>Base de datos</dt>
            <dd>
              {value.database === 'ready' ? 'Disponible' : 'No disponible'}
            </dd>
            <dt>Servicio</dt>
            <dd>{value.status === 'ready' ? 'Listo' : 'No disponible'}</dd>
          </dl>
        )}
        <p>
          Explora los componentes registrados en el{' '}
          <a href="/catalog">catálogo</a>.
        </p>
      </Container>
    </>
  );
};
