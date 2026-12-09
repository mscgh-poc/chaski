import { useEffect } from 'react';
import { Progress } from '@backstage/core-components';
import { discoveryApiRef, useApi } from '@backstage/frontend-plugin-api';
import { Container } from '@backstage/ui';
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

  useEffect(() => {
    document.title = 'Chaski · Portal de ingeniería';
  }, []);

  const { value, loading, error } = useAsync(async () => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const response = await fetch(`${baseUrl}/capabilities`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as Capabilities;
  }, [discoveryApi]);

  return (
    <div className="chaski-home">
      <Container>
        <div className="chaski-workspace">
          <header
            className="chaski-topbar"
            aria-labelledby="chaski-welcome-title"
          >
            <div className="chaski-topbar-copy">
              <h1 id="chaski-welcome-title">Chaski · Panel operativo</h1>
              <p>
                Gestiona repositorios, pipelines, evidencias de seguridad,
                despliegues y métricas de entrega de tu equipo desde un solo
                lugar.
              </p>
            </div>
            <div className="chaski-topbar-actions">
              <a className="chaski-btn chaski-btn--primary" href="/create">
                Crear servicio
              </a>
              <a className="chaski-btn" href="/catalog">
                Explorar catálogo
              </a>
            </div>
          </header>

          <section
            className="chaski-platform-strip"
            aria-labelledby="chaski-platform-status-title"
          >
            <h2 id="chaski-platform-status-title">Estado de la plataforma</h2>
            {loading && <Progress />}
            {error && (
              <p role="alert" className="chaski-alert chaski-alert--danger">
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
              <dl className="chaski-status-inline">
                <div className="chaski-status-pill">
                  <dt>Entorno de trabajo</dt>
                  <dd>{value.mode}</dd>
                </div>
                <div className="chaski-status-pill">
                  <dt>Base de datos</dt>
                  <dd>
                    <span
                      className={`chaski-badge ${
                        value.database === 'ready'
                          ? 'chaski-badge--ok'
                          : 'chaski-badge--danger'
                      }`}
                    >
                      {value.database === 'ready'
                        ? 'Disponible'
                        : 'No disponible'}
                    </span>
                  </dd>
                </div>
                <div className="chaski-status-pill">
                  <dt>Servicio</dt>
                  <dd>
                    <span
                      className={`chaski-badge ${
                        value.status === 'ready'
                          ? 'chaski-badge--ok'
                          : 'chaski-badge--danger'
                      }`}
                    >
                      {value.status === 'ready' ? 'Listo' : 'No disponible'}
                    </span>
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

          <nav
            className="chaski-section-nav"
            aria-label="Secciones del panel operativo"
          >
            <a href="#repositorios">Repositorios</a>
            <a href="#actividad">Actividad y despliegues</a>
            <a href="#evidencias">Evidencias</a>
            <a href="#metricas">Métricas</a>
            <a href="#operaciones">Operaciones y Fix</a>
            <span className="chaski-section-nav-spacer" aria-hidden="true" />
            <a href="#simulacion">Entorno de simulación</a>
          </nav>

          <div id="repositorios">
            <RepositoriesPanel />
          </div>
          <div id="actividad">
            <EnginePanel />
          </div>
          <div id="evidencias">
            <RunnerEvidencePanel />
          </div>
          <div id="metricas">
            <MetricsPanel />
          </div>
          <div id="operaciones">
            <AssistancePanel />
          </div>

          <div id="simulacion" className="chaski-sandbox-divider">
            <div className="chaski-sandbox-banner">
              <span className="chaski-badge chaski-badge--sim">SIMULATED</span>
              <span>
                Herramientas opcionales de ensayo sin impacto en calidad real ni
                despliegues productivos.
              </span>
            </div>
            <SimulationPanel />
            <DeliveryDemoPanel />
          </div>
        </div>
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
