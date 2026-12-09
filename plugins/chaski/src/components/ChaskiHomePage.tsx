import { Progress } from '@backstage/core-components';
import { discoveryApiRef, useApi } from '@backstage/frontend-plugin-api';
import { Header, Container } from '@backstage/ui';
import useAsync from 'react-use/esm/useAsync';
import { RepositoriesPanel } from './RepositoriesPanel';
import { EnginePanel } from './EnginePanel';
import { PullRequestReviewPanel } from './PullRequestReviewPanel';
import { SimulationPanel } from './SimulationPanel';
import { RunnerEvidencePanel } from './RunnerEvidencePanel';
import { DeliveryDemoPanel } from './DeliveryDemoPanel';
import { AssistancePanel } from './AssistancePanel';
import { MetricsPanel } from './MetricsPanel';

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
    <div className="chaski-home">
      <Header title="Chaski · Pull requests" />
      <Container>
        <section className="chaski-review-intro">
          <div>
            <span className="chaski-eyebrow">REVISIÓN DE CÓDIGO</span>
            <h1>Tu pull request, de un vistazo.</h1>
            <p>
              Título, commits, cambios y resultados reales del pipeline en un
              mismo espacio.
            </p>
          </div>
          <span className="chaski-local-badge">REAL_LOCAL · DOCKER</span>
        </section>
        <PullRequestReviewPanel />
        <details className="chaski-tools">
          <summary>Más herramientas de Chaski</summary>
          <section aria-labelledby="chaski-platform-title">
            <h2 id="chaski-platform-title">Estado de la plataforma</h2>
            {loading && <Progress />}
            {error && (
              <p role="alert">
                No se pudo consultar el backend de Chaski. Comprueba que el
                servicio esté iniciado y que PostgreSQL esté disponible.
              </p>
            )}
            {value && (
              <dl className="chaski-status-grid">
                <div className="chaski-status-card">
                  <dt>Entorno de trabajo</dt>
                  <dd>{value.mode}</dd>
                </div>
                <div className="chaski-status-card">
                  <dt>Base de datos</dt>
                  <dd>
                    {value.database === 'ready'
                      ? 'Disponible'
                      : 'No disponible'}
                  </dd>
                </div>
                <div className="chaski-status-card">
                  <dt>Servicio</dt>
                  <dd>
                    {value.status === 'ready' ? 'Listo' : 'No disponible'}
                  </dd>
                </div>
              </dl>
            )}
          </section>
          <RepositoriesPanel />
          <EnginePanel />
          <SimulationPanel />
          <RunnerEvidencePanel />
          <DeliveryDemoPanel />
          <AssistancePanel />
          <MetricsPanel />
        </details>
      </Container>
    </div>
  );
};
