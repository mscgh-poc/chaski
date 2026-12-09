import { useState } from 'react';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

const labels: Record<string, string> = {
  reconcile: 'Iniciar reconciliación demo',
  approve: 'Aprobar demo',
  healthy: 'Registrar salud demo',
  failure: 'Registrar fallo demo',
  'dast-pass': 'DAST aprobado demo',
  'dast-fail': 'DAST fallido demo',
  'dast-error': 'DAST error demo',
  qa: 'Promover demo a QA',
  'request-production': 'Solicitar aprobación demo',
};

function actions(row: any): string[] {
  if (row.state === 'REQUESTED') return ['reconcile'];
  if (row.state === 'AWAITING_APPROVAL') return ['approve'];
  if (!['HEALTHY', 'VERIFYING'].includes(row.state)) return [];
  const result = ['healthy', 'failure'];
  if (row.state === 'HEALTHY') {
    result.push('dast-pass', 'dast-fail', 'dast-error');
    if (row.environment === 'dev') result.push('qa');
    if (row.environment === 'qa') result.push('request-production');
  }
  return result;
}

export function DeliveryDemoPanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [revision, refresh] = useState(0);
  const [message, setMessage] = useState('');
  const [selected, select] = useState('');
  const [busy, setBusy] = useState(false);

  const { value, error } = useAsync(async () => {
    const base = await discovery.getBaseUrl('chaski');
    const [runs, deliveries] = await Promise.all([
      api.fetch(`${base}/simulations`),
      api.fetch(`${base}/delivery-demos`),
    ]);
    if (!runs.ok || !deliveries.ok) throw new Error('Consulta fallida');
    return {
      runs: (await runs.json()).items.filter(
        (r: any) => r.decision === 'PASS' && !r.purged_at,
      ),
      items: (await deliveries.json()).items,
    };
  }, [api, discovery, revision]);

  async function act(row?: any, action?: string) {
    setBusy(true);
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(
        `${base}/delivery-demos${row ? `/${row.id}/actions` : ''}`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'Idempotency-Key': `demo-delivery-${selected}`,
          },
          body: JSON.stringify(
            row
              ? {
                  action,
                  revision: row.revision,
                  subjectDigest: row.subject_digest,
                }
              : { sourceRunId: selected },
          ),
        },
      );
      if (!response.ok)
        throw new Error((await response.json()).message || 'Acción rechazada');
      setMessage('Escenario SIMULATED guardado.');
      refresh(n => n + 1);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Acción rechazada');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="chaski-panel chaski-panel--sandbox"
      aria-labelledby="delivery-title"
    >
      <div className="chaski-panel-header">
        <div>
          <h2 id="delivery-title">Entregas y recuperación · SIMULATED</h2>
          <p className="chaski-panel-subtitle">
            Ensayo persistente de promociones, aprobaciones y fallos sin
            modificar entornos Kubernetes reales.
          </p>
        </div>
        <span className="chaski-badge chaski-badge--sim">SIMULATED</span>
      </div>

      {error && (
        <p className="chaski-alert chaski-alert--danger" role="alert">
          No se pudieron cargar las entregas simuladas.
        </p>
      )}

      <div className="chaski-form-row">
        <label className="chaski-field chaski-field--grow">
          <span className="chaski-field-label">Fuente simulada aprobada</span>
          <select
            className="chaski-select"
            value={selected}
            onChange={e => select(e.target.value)}
          >
            <option value="">Selecciona evidencia</option>
            {value?.runs.map((r: any) => (
              <option key={r.id} value={r.id}>
                {r.id.slice(0, 8)} · PASS SIMULATED
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="chaski-btn"
          disabled={busy || !selected}
          onClick={() => act()}
        >
          Crear entrega demo
        </button>
      </div>
      {!selected && (
        <p className="chaski-field-hint">
          Selecciona una evidencia simulada con estado PASS para crear un
          escenario de entrega.
        </p>
      )}

      {message && (
        <p role="status" className="chaski-alert">
          {message}
        </p>
      )}

      {Boolean(value?.items.length) && (
        <ul className="chaski-list">
          {value?.items.map((row: any) => (
            <li key={row.id} className="chaski-list-item">
              <div className="chaski-list-main">
                <span className="chaski-badge chaski-badge--sim">SIMULATED</span>
                <code className="chaski-code">{row.id.slice(0, 8)}</code>
                <span>{row.environment}</span>
                <strong>{row.state}</strong>
                <span>DAST {row.dast}</span>
              </div>
              <div className="chaski-actions">
                {actions(row).map(action => (
                  <button
                    key={action}
                    type="button"
                    className="chaski-btn chaski-btn--sm"
                    disabled={busy}
                    onClick={() => act(row, action)}
                  >
                    {labels[action]} · SIMULATED
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
