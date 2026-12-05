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
  deployments?: { job_id: string; sha: string; state: string; observed_commit: string | null }[];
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
export function EnginePanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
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
  return (
    <section aria-labelledby="chaski-engine-title">
      <h2 id="chaski-engine-title">Eventos y trabajos</h2>
      <button
        type="button"
        disabled={loading}
        onClick={() => setRevision(r => r + 1)}
      >
        Actualizar actividad
      </button>
      {error && <p role="status">No se pudo consultar la actividad.</p>}
      {message && <p role="status">{message}</p>}
      {value && (
        <>
          <p>
            Últimos {value.events.length} eventos · {value.jobs.length} trabajos
            visibles (máximo 30).
          </p>
          {value.cursors.map(c => (
            <p key={c.repository_id}>
              Sincronización {c.repository_id.slice(0, 8)}:{' '}
              <strong>{c.status}</strong>
              {c.last_error ? ` · ${c.last_error}` : ''}
            </p>
          ))}
          <div className="chaski-status-grid">
            {value.jobs.map(job => (
              <article className="chaski-status-card" key={job.id}>
                <h3>{job.type}</h3>
                <p>
                  <strong>{job.state}</strong> · intento {job.attempts}
                </p>
                <p>
                  SHA <code>{job.head_sha.slice(0, 12)}</code>
                </p>
                <small>Correlación: {job.correlation_id}</small>
              </article>
            ))}
          </div>
          {value.deployments?.length ? (
            <>
              <h3>Despliegues a dev</h3>
              <ul>
                {value.deployments.map((deployment, index) => (
                  <li key={deployment.job_id}>
                    <strong>{deployment.state}</strong> ·{' '}
                    <code>{deployment.sha.slice(0, 12)}</code>
                    {deployment.observed_commit ? (
                      <> · GitOps <code>{deployment.observed_commit.slice(0, 12)}</code></>
                    ) : null}
                    {index === 0 && deployment.state === 'HEALTHY' ? (
                      <> · <a href="http://127.0.0.1:18080/health/ready">Salud por port-forward local</a></>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {value.devHealth ? (
            <section aria-label="Incidentes de dev">
              <h3>Incidentes de dev</h3>
              {value.devHealth.incidents.length ? (
                <ul>
                  {value.devHealth.incidents.map(incident => (
                    <li key={incident.id}>
                      <strong>{incidentLabels[incident.state]}</strong> · SHA{' '}
                      <code>{incident.sha.slice(0, 12)}</code> · GitOps{' '}
                      <code>{incident.commit.slice(0, 12)}</code> ·{' '}
                      <time dateTime={new Date(incident.detectedAt).toISOString()}>
                        {new Date(incident.detectedAt).toLocaleString('es-PE')}
                      </time>
                      {incident.recoveryMs !== null ? (
                        <> · Recuperación en {seconds.format(incident.recoveryMs / 1000)} s</>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  {value.devHealth.status === 'available'
                    ? 'Sin incidentes visibles.'
                    : 'El diario local todavía no está disponible.'}
                </p>
              )}
            </section>
          ) : null}
          <details>
            <summary>Ver eventos</summary>
            <ul>
              {value.events.map(e => (
                <li key={e.id}>
                  {e.type} · PR #{e.payload.number} ·{' '}
                  <code>{e.payload.subjectSha.slice(0, 12)}</code> ·{' '}
                  {e.correlation_id}
                </li>
              ))}
            </ul>
          </details>
          {value.deliveries
            .filter(d => d.state === 'DLQ')
            .map(d => (
              <p key={d.id}>
                Entrega fallida {d.id} · {d.attempts} intentos{' '}
                {value.canRetry && (
                  <button type="button" onClick={() => retry(d.id)}>
                    Reintentar entrega
                  </button>
                )}
              </p>
            ))}
        </>
      )}
    </section>
  );
}
