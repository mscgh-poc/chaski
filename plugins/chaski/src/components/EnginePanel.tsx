import { useState } from 'react';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

type Engine = {
  events: {
    id: string;
    type: string;
    correlation_id: string;
    payload: { number: number; subjectSha: string };
  }[];
  jobs: {
    id: string;
    type: string;
    state: string;
    head_sha: string;
    correlation_id: string;
    attempts: number;
  }[];
  cursors: {
    repository_id: string;
    status: string;
    last_success_at: number | null;
    last_error: string | null;
  }[];
  deliveries: { id: string; state: string; attempts: number }[];
  deployments?: {
    job_id: string;
    sha: string;
    state: string;
    observed_commit: string | null;
  }[];
  devHealth?: {
    status: 'available' | 'unavailable';
    incidents: {
      id: string;
      sha: string;
      commit: string;
      state: 'RESTORING' | 'RECOVERED' | 'ESCALATED';
      detectedAt: number;
      recoveryMs: number | null;
    }[];
  };
  canRetry: boolean;
};

const incidentLabels = {
  RESTORING: 'Restaurando',
  RECOVERED: 'Recuperado',
  ESCALATED: 'Escalado',
};

const seconds = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });

function stateBadgeClass(state: string): string {
  const upper = state.toUpperCase();
  if (
    upper.includes('PASS') ||
    upper === 'HEALTHY' ||
    upper === 'RECOVERED' ||
    upper === 'COMPLETED' ||
    upper === 'OK'
  ) {
    return 'chaski-badge--ok';
  }
  if (
    upper.includes('FAIL') ||
    upper.includes('ERROR') ||
    upper === 'ESCALATED' ||
    upper === 'DLQ'
  ) {
    return 'chaski-badge--danger';
  }
  if (
    upper.includes('RUN') ||
    upper.includes('PEND') ||
    upper === 'RESTORING' ||
    upper === 'QUEUED'
  ) {
    return 'chaski-badge--warn';
  }
  return '';
}

export function EnginePanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const [stateFilter, setStateFilter] = useState<string>('ALL');

  const { value, loading, error } = useAsync(async () => {
    const base = await discovery.getBaseUrl('chaski');
    const response = await api.fetch(`${base}/engine`);
    if (!response.ok) throw new Error('Consulta no disponible');
    return (await response.json()) as Engine;
  }, [api, discovery, revision]);

  async function retry(id: string) {
    setMessage('Solicitando reintento…');
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(
        `${base}/engine/deliveries/${id}/retry`,
        { method: 'POST' },
      );
      if (!response.ok) throw new Error('Reintento rechazado');
      setMessage('Reintento encolado con historial conservado.');
      setRevision(r => r + 1);
    } catch {
      setMessage(
        'No se pudo reintentar. Comprueba tu rol y el estado de la entrega.',
      );
    }
  }

  const uniqueStates = value
    ? Array.from(new Set(value.jobs.map(j => j.state)))
    : [];
  const filteredJobs = value
    ? stateFilter === 'ALL'
      ? value.jobs
      : value.jobs.filter(j => j.state === stateFilter)
    : [];

  return (
    <section className="chaski-panel" aria-labelledby="chaski-engine-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="chaski-engine-title">Eventos y trabajos</h2>
          <p className="chaski-panel-subtitle">
            Historial reciente de ejecuciones de pipeline, despliegues en
            entorno de desarrollo e incidentes de salud.
          </p>
        </div>
        <button
          type="button"
          className="chaski-btn chaski-btn--sm"
          disabled={loading}
          onClick={() => setRevision(r => r + 1)}
        >
          {loading ? 'Actualizando…' : 'Actualizar actividad'}
        </button>
      </div>

      {error && (
        <p role="status" className="chaski-alert chaski-alert--danger">
          No se pudo consultar la actividad.
        </p>
      )}
      {message && (
        <p role="status" className="chaski-alert">
          {message}
        </p>
      )}

      {value && (
        <>
          <div className="chaski-meta">
            <span>
              Últimos <strong>{value.events.length}</strong> eventos ·{' '}
              <strong>{value.jobs.length}</strong> trabajos visibles (máximo 30)
            </span>
            {value.cursors.map(c => (
              <span key={c.repository_id} className="chaski-badge">
                Sync {c.repository_id.slice(0, 8)}: {c.status}
                {c.last_error ? ` · ${c.last_error}` : ''}
              </span>
            ))}
          </div>

          {uniqueStates.length > 1 && (
            <div className="chaski-filter-bar" role="group" aria-label="Filtrar trabajos por estado">
              <button
                type="button"
                className="chaski-filter-btn"
                aria-pressed={stateFilter === 'ALL'}
                onClick={() => setStateFilter('ALL')}
              >
                Todos ({value.jobs.length})
              </button>
              {uniqueStates.map(st => {
                const count = value.jobs.filter(j => j.state === st).length;
                return (
                  <button
                    key={st}
                    type="button"
                    className="chaski-filter-btn"
                    aria-pressed={stateFilter === st}
                    onClick={() => setStateFilter(st)}
                  >
                    {st} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {filteredJobs.length > 0 ? (
            <div className="chaski-table-wrap">
              <table className="chaski-table">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Estado</th>
                    <th>SHA</th>
                    <th>Intento</th>
                    <th>Correlación</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredJobs.map(job => (
                    <tr key={job.id}>
                      <td>
                        <strong>{job.type}</strong>
                      </td>
                      <td>
                        <span
                          className={`chaski-badge ${stateBadgeClass(
                            job.state,
                          )}`}
                        >
                          {job.state}
                        </span>
                      </td>
                      <td>
                        <code className="chaski-code">
                          {job.head_sha.slice(0, 12)}
                        </code>
                      </td>
                      <td>intento {job.attempts}</td>
                      <td>
                        <small>Correlación: {job.correlation_id}</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="chaski-empty">
              No hay trabajos registrados para el filtro seleccionado.
            </p>
          )}

          {value.deployments?.length ? (
            <div>
              <h3>Despliegues a dev</h3>
              <ul className="chaski-list" style={{ marginTop: 8 }}>
                {value.deployments.map((deployment, index) => (
                  <li key={deployment.job_id} className="chaski-list-item">
                    <div className="chaski-list-main">
                      <strong
                        className={`chaski-badge ${stateBadgeClass(
                          deployment.state,
                        )}`}
                      >
                        {deployment.state}
                      </strong>
                      <span>
                        SHA{' '}
                        <code className="chaski-code">
                          {deployment.sha.slice(0, 12)}
                        </code>
                      </span>
                      {deployment.observed_commit ? (
                        <span>
                          GitOps{' '}
                          <code className="chaski-code">
                            {deployment.observed_commit.slice(0, 12)}
                          </code>
                        </span>
                      ) : null}
                    </div>
                    {index === 0 && deployment.state === 'HEALTHY' ? (
                      <a
                        className="chaski-btn chaski-btn--sm"
                        href="http://127.0.0.1:18080/health/ready"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Verificar endpoint de salud
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {value.devHealth ? (
            <section aria-label="Incidentes de dev">
              <h3>Incidentes de dev</h3>
              {value.devHealth.incidents.length ? (
                <ul className="chaski-list" style={{ marginTop: 8 }}>
                  {value.devHealth.incidents.map(incident => (
                    <li key={incident.id} className="chaski-list-item">
                      <div className="chaski-list-main">
                        <strong
                          className={`chaski-badge ${stateBadgeClass(
                            incident.state,
                          )}`}
                        >
                          {incidentLabels[incident.state]}
                        </strong>
                        <span>
                          SHA{' '}
                          <code className="chaski-code">
                            {incident.sha.slice(0, 12)}
                          </code>
                        </span>
                        <span>
                          GitOps{' '}
                          <code className="chaski-code">
                            {incident.commit.slice(0, 12)}
                          </code>
                        </span>
                        <time
                          dateTime={new Date(incident.detectedAt).toISOString()}
                        >
                          {new Date(incident.detectedAt).toLocaleString('es-PE')}
                        </time>
                        {incident.recoveryMs !== null ? (
                          <span>
                            Recuperación en{' '}
                            {seconds.format(incident.recoveryMs / 1000)} s
                          </span>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="chaski-empty" style={{ marginTop: 8 }}>
                  {value.devHealth.status === 'available'
                    ? 'Sin incidentes visibles en desarrollo.'
                    : 'El registro de salud todavía no tiene eventos.'}
                </p>
              )}
            </section>
          ) : null}

          <details className="chaski-details">
            <summary>Ver eventos ({value.events.length})</summary>
            <ul className="chaski-list" style={{ marginTop: 10 }}>
              {value.events.map(e => (
                <li key={e.id} className="chaski-list-item">
                  <span>
                    {e.type} · PR #{e.payload.number} ·{' '}
                    <code className="chaski-code">
                      {e.payload.subjectSha.slice(0, 12)}
                    </code>{' '}
                    · {e.correlation_id}
                  </span>
                </li>
              ))}
            </ul>
          </details>

          {value.deliveries
            .filter(d => d.state === 'DLQ')
            .map(d => (
              <div key={d.id} className="chaski-list-item">
                <span>
                  <span className="chaski-badge chaski-badge--danger">DLQ</span>{' '}
                  Entrega fallida <code className="chaski-code">{d.id}</code> ·{' '}
                  {d.attempts} intentos
                </span>
                {value.canRetry && (
                  <button
                    type="button"
                    className="chaski-btn chaski-btn--sm"
                    onClick={() => retry(d.id)}
                  >
                    Reintentar entrega
                  </button>
                )}
              </div>
            ))}
        </>
      )}
    </section>
  );
}
