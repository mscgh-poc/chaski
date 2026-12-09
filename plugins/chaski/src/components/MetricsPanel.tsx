import { useState } from 'react';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

type MetricsPayload = {
  title: string;
  definitionVersion: string;
  caveat: string;
  windowDays: number;
  environment: string;
  origin: 'REAL_LOCAL' | 'SIMULATED';
  metrics: {
    deploymentFrequency: {
      status: string;
      value: number | null;
      count: number;
      unit: string;
    };
    leadTime: {
      status: string;
      value: number | null;
      sampleSize: number;
      unit: string;
    };
    changeFailureRate: {
      status: string;
      value: number | null;
      failedCount: number;
      eligibleCount: number;
      provisional: boolean;
      unit: string;
    };
    recoveryTime: {
      status: string;
      value: number | null;
      recoveredCount: number;
      openIncidents: Array<{ incidentId: string; elapsedMinutes: number }>;
      unit: string;
    };
  };
  auxiliary: {
    note: string;
    pipelineMedianSeconds: number | null;
    fixRequested: number;
    fixVerified: number;
    provisionsCompleted: number;
  };
  records: {
    deployments: Array<{
      deploymentId: string;
      commitSha: string;
      status: string;
      appliedAt: string;
    }>;
  };
};

export const MetricsPanel = () => {
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const [origin, setOrigin] = useState<'REAL_LOCAL' | 'SIMULATED'>(
    'REAL_LOCAL',
  );
  const [environment, setEnvironment] = useState<'prod-local' | 'qa' | 'dev'>(
    'prod-local',
  );

  const { value, loading, error } = useAsync(async () => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const query = `windowDays=7&environment=${encodeURIComponent(
      environment,
    )}&origin=${encodeURIComponent(origin)}`;
    const response = await fetchApi.fetch(`${baseUrl}/metrics?${query}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as MetricsPayload;
  }, [discoveryApi, fetchApi, origin, environment]);

  const exportFile = async (format: 'json' | 'csv') => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const query = `format=${format}&windowDays=7&environment=${encodeURIComponent(
      environment,
    )}&origin=${encodeURIComponent(origin)}`;
    const response = await fetchApi.fetch(`${baseUrl}/metrics/export?${query}`);
    if (!response.ok) return;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chaski-metrics-${origin.toLowerCase()}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="chaski-panel" aria-labelledby="chaski-metrics-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="chaski-metrics-title">Métricas de entrega</h2>
          <p className="chaski-panel-subtitle">
            Indicadores DORA y métricas operativas con separación estricta entre
            ejecuciones reales y simulaciones.
          </p>
        </div>
        <div className="chaski-actions">
          <button
            type="button"
            className="chaski-btn chaski-btn--sm"
            onClick={() => exportFile('json')}
          >
            Exportar JSON
          </button>
          <button
            type="button"
            className="chaski-btn chaski-btn--sm"
            onClick={() => exportFile('csv')}
          >
            Exportar CSV
          </button>
        </div>
      </div>

      <div className="chaski-form-row">
        <label className="chaski-field">
          <span className="chaski-field-label">Origen</span>
          <select
            className="chaski-select"
            value={origin}
            onChange={e =>
              setOrigin(e.target.value as 'REAL_LOCAL' | 'SIMULATED')
            }
          >
            <option value="REAL_LOCAL">REAL_LOCAL (operación real)</option>
            <option value="SIMULATED">SIMULATED (simulación)</option>
          </select>
        </label>
        <label className="chaski-field">
          <span className="chaski-field-label">Entorno</span>
          <select
            className="chaski-select"
            value={environment}
            onChange={e =>
              setEnvironment(e.target.value as 'prod-local' | 'qa' | 'dev')
            }
          >
            <option value="prod-local">prod-local</option>
            <option value="qa">qa</option>
            <option value="dev">dev</option>
          </select>
        </label>
      </div>

      {loading && <p className="chaski-field-hint">Cargando métricas…</p>}
      {error && (
        <p className="chaski-alert chaski-alert--danger" role="alert">
          No se pudieron cargar las métricas ({error.message}).
        </p>
      )}

      {value && (
        <>
          <dl className="chaski-metrics-grid">
            <div className="chaski-metric-tile">
              <dt>Frecuencia de despliegue ({value.windowDays}d UTC)</dt>
              <dd>
                {value.metrics.deploymentFrequency.status === 'NO_DATA'
                  ? 'Sin datos'
                  : `${value.metrics.deploymentFrequency.value} ${value.metrics.deploymentFrequency.unit}`}
              </dd>
              <p>
                Muestra: {value.metrics.deploymentFrequency.count} ·{' '}
                {value.origin} · {value.environment}
              </p>
            </div>
            <div className="chaski-metric-tile">
              <dt>Lead time (mediana)</dt>
              <dd>
                {value.metrics.leadTime.status === 'NO_DATA'
                  ? 'Sin datos'
                  : `${value.metrics.leadTime.value} ${value.metrics.leadTime.unit}`}
              </dd>
              <p>Muestra: {value.metrics.leadTime.sampleSize} cambios</p>
            </div>
            <div className="chaski-metric-tile">
              <dt>Tasa de fallos de cambio</dt>
              <dd>
                {value.metrics.changeFailureRate.status === 'NO_DATA'
                  ? 'Sin datos'
                  : `${value.metrics.changeFailureRate.value}%`}
              </dd>
              <p>
                {value.metrics.changeFailureRate.failedCount}/
                {value.metrics.changeFailureRate.eligibleCount}
                {value.metrics.changeFailureRate.provisional
                  ? ' (provisional <24h)'
                  : ''}
              </p>
            </div>
            <div className="chaski-metric-tile">
              <dt>Tiempo de recuperación (mediana)</dt>
              <dd>
                {value.metrics.recoveryTime.status === 'NO_DATA'
                  ? 'Sin datos'
                  : `${value.metrics.recoveryTime.value} ${value.metrics.recoveryTime.unit}`}
              </dd>
              <p>
                Recuperados: {value.metrics.recoveryTime.recoveredCount} ·
                Abiertos: {value.metrics.recoveryTime.openIncidents.length}
              </p>
            </div>
          </dl>

          <div className="chaski-meta">
            <span>
              <strong>Indicadores auxiliares:</strong> mediana de pipeline{' '}
              {value.auxiliary.pipelineMedianSeconds === null
                ? 'Sin datos'
                : `${value.auxiliary.pipelineMedianSeconds}s`}
            </span>
            <span>
              Fix aplicados/solicitados: {value.auxiliary.fixVerified}/
              {value.auxiliary.fixRequested}
            </span>
            <span>
              Repositorios aprovisionados: {value.auxiliary.provisionsCompleted}
            </span>
          </div>
        </>
      )}
    </section>
  );
};
