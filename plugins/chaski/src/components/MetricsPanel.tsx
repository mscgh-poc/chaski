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

function formatUnit(unit: string): string {
  if (unit === 'despliegues/día') return 'deploys/day';
  if (unit === 'minutos') return 'min';
  return unit;
}

export const MetricsPanel = () => {
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const [environment, setEnvironment] = useState<'prod-local' | 'qa' | 'dev'>(
    'prod-local',
  );

  const { value, loading, error } = useAsync(async () => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const query = `windowDays=7&environment=${encodeURIComponent(
      environment,
    )}&origin=REAL_LOCAL`;
    const response = await fetchApi.fetch(`${baseUrl}/metrics?${query}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as MetricsPayload;
  }, [discoveryApi, fetchApi, environment]);

  const exportFile = async (format: 'json' | 'csv') => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const query = `format=${format}&windowDays=7&environment=${encodeURIComponent(
      environment,
    )}&origin=REAL_LOCAL`;
    const response = await fetchApi.fetch(`${baseUrl}/metrics/export?${query}`);
    if (!response.ok) return;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chaski-metrics-${environment}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="chaski-panel" aria-labelledby="chaski-metrics-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="chaski-metrics-title">Delivery Metrics</h2>
          <p className="chaski-panel-subtitle">
            DORA performance indicators and engineering throughput measured from
            verified deployments over a 7-day UTC window.
          </p>
        </div>
        <div className="chaski-actions">
          <button
            type="button"
            className="chaski-btn chaski-btn--sm"
            onClick={() => exportFile('json')}
          >
            Export JSON
          </button>
          <button
            type="button"
            className="chaski-btn chaski-btn--sm"
            onClick={() => exportFile('csv')}
          >
            Export CSV
          </button>
        </div>
      </div>

      <div className="chaski-form-row">
        <label className="chaski-field">
          <span className="chaski-field-label">Target Environment</span>
          <select
            className="chaski-select"
            value={environment}
            onChange={e =>
              setEnvironment(e.target.value as 'prod-local' | 'qa' | 'dev')
            }
          >
            <option value="prod-local">Production (prod-local)</option>
            <option value="qa">QA (qa)</option>
            <option value="dev">Development (dev)</option>
          </select>
        </label>
      </div>

      {loading && <p className="chaski-field-hint">Loading metrics…</p>}
      {error && (
        <p className="chaski-alert chaski-alert--danger" role="alert">
          Unable to load delivery metrics ({error.message}).
        </p>
      )}

      {value && (
        <>
          <dl className="chaski-metrics-grid">
            <div className="chaski-metric-tile">
              <dt>Deployment Frequency ({value.windowDays}d UTC)</dt>
              <dd>
                {value.metrics.deploymentFrequency.status === 'NO_DATA'
                  ? 'No data'
                  : `${value.metrics.deploymentFrequency.value} ${formatUnit(
                      value.metrics.deploymentFrequency.unit,
                    )}`}
              </dd>
              <p>
                {value.metrics.deploymentFrequency.count} deployments ·{' '}
                {value.environment}
              </p>
            </div>
            <div className="chaski-metric-tile">
              <dt>Lead Time for Changes (median)</dt>
              <dd>
                {value.metrics.leadTime.status === 'NO_DATA'
                  ? 'No data'
                  : `${value.metrics.leadTime.value} ${formatUnit(
                      value.metrics.leadTime.unit,
                    )}`}
              </dd>
              <p>Sample: {value.metrics.leadTime.sampleSize} changes</p>
            </div>
            <div className="chaski-metric-tile">
              <dt>Change Failure Rate</dt>
              <dd>
                {value.metrics.changeFailureRate.status === 'NO_DATA'
                  ? 'No data'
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
              <dt>Mean Time to Recovery (median)</dt>
              <dd>
                {value.metrics.recoveryTime.status === 'NO_DATA'
                  ? 'No data'
                  : `${value.metrics.recoveryTime.value} ${formatUnit(
                      value.metrics.recoveryTime.unit,
                    )}`}
              </dd>
              <p>
                Recovered: {value.metrics.recoveryTime.recoveredCount} · Open:{' '}
                {value.metrics.recoveryTime.openIncidents.length}
              </p>
            </div>
          </dl>

          <div className="chaski-meta">
            <span>
              <strong>Engineering throughput:</strong> median pipeline duration{' '}
              {value.auxiliary.pipelineMedianSeconds === null
                ? 'No data'
                : `${value.auxiliary.pipelineMedianSeconds}s`}
            </span>
            <span>
              Fixes verified/requested: {value.auxiliary.fixVerified}/
              {value.auxiliary.fixRequested}
            </span>
            <span>
              Services provisioned: {value.auxiliary.provisionsCompleted}
            </span>
          </div>
        </>
      )}
    </section>
  );
};
