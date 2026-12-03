import { Progress } from '@backstage/core-components';
import { discoveryApiRef, useApi } from '@backstage/frontend-plugin-api';
import { Header, Container } from '@backstage/ui';
import useAsync from 'react-use/esm/useAsync';
import { RepositoriesPanel } from './RepositoriesPanel';
import { EnginePanel } from './EnginePanel';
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
      <Header title="Chaski" />
      <Container>
        <section
          className="chaski-welcome"
          aria-labelledby="chaski-welcome-title"
        >
          <div className="chaski-welcome-copy">
            <span className="chaski-eyebrow">TU PUNTO DE PARTIDA</span>
            <h1 id="chaski-welcome-title">
              Dale vida a tu
              <br />
              <span>próxima idea.</span>
            </h1>
            <p>
              Tus servicios, tu equipo y todo lo que necesitas para avanzar. En
              un solo lugar.
            </p>
            <a className="chaski-primary-link" href="/catalog">
              Explorar catálogo <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="chaski-trail" aria-hidden="true">
            <svg viewBox="0 0 360 260" fill="none">
              <path
                className="chaski-trail-grid"
                d="M0 65H360M0 130H360M0 195H360M90 0V260M180 0V260M270 0V260"
              />
              <path
                className="chaski-trail-line"
                d="M35 210H115V145H195V80H275V30H330"
              />
              <circle cx="35" cy="210" r="8" fill="#65dac0" />
              <circle cx="195" cy="145" r="8" fill="#ffb18a" />
              <circle
                className="chaski-trail-beacon"
                cx="275"
                cy="80"
                r="16"
                fill="#65dac0"
              />
              <path
                d="m320 20 10 10-10 10"
                stroke="#ffb18a"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Conecta. Construye. Avanza.</span>
          </div>
        </section>
        <div className="chaski-section-label">
          <span className="chaski-eyebrow">AQUÍ Y AHORA</span>
        </div>
        <h2>Estado de la plataforma</h2>
        {loading && <Progress />}
        {error && (
          <p role="alert">
            No se pudo consultar el backend de Chaski. Comprueba que el servicio
            esté iniciado y que PostgreSQL esté disponible.
          </p>
        )}
        {value && (
          <dl className="chaski-status-grid">
            <div className="chaski-status-card">
              <dt>
                <span aria-hidden="true">◈</span> Entorno de trabajo
              </dt>
              <dd>{value.mode}</dd>
              <p>Tu espacio de desarrollo</p>
            </div>
            <div className="chaski-status-card">
              <dt>
                <span aria-hidden="true">▤</span> Base de datos
              </dt>
              <dd>
                {value.database === 'ready' ? 'Disponible' : 'No disponible'}
              </dd>
              <p>Conexión con la plataforma</p>
            </div>
            <div className="chaski-status-card">
              <dt>
                <span aria-hidden="true">↗</span> Servicio
              </dt>
              <dd>{value.status === 'ready' ? 'Listo' : 'No disponible'}</dd>
              <p>Chaski está a tu alcance</p>
            </div>
          </dl>
        )}
        <p>
          Explora los componentes registrados en el{' '}
          <a href="/catalog">catálogo</a>.
        </p>
        <RepositoriesPanel />
        <EnginePanel />
        <SimulationPanel />
        <RunnerEvidencePanel />
        <DeliveryDemoPanel />
        <AssistancePanel />
        <MetricsPanel />
      </Container>
    </div>
  );
};
