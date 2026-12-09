import { useState } from 'react';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

type Evidence = {
  job_id: string;
  sha: string;
  origin: 'REAL_LOCAL';
  outcome: string;
  decision: string;
  created_at: number;
};

export function RunnerEvidencePanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [message, setMessage] = useState('');
  const { value, error } = useAsync(async () => {
    const base = await discovery.getBaseUrl('chaski');
    const response = await api.fetch(`${base}/evidence/runs`);
    if (!response.ok) throw new Error('Consulta fallida');
    return (await response.json()).items as Evidence[];
  }, [api, discovery]);

  async function archive(id: string, receipt = false) {
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(
        `${base}/evidence/runs/${id}/${receipt ? 'receipt' : 'archive'}`,
      );
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = receipt
        ? `REAL_LOCAL-${id}-receipt.json`
        : `REAL_LOCAL-${id}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(
        'Evidencia verificada. Conserva el archivo ZIP y su recibo para auditoría externa.',
      );
    } catch {
      setMessage('Evidencia no disponible o integridad inválida.');
    }
  }

  return (
    <section className="chaski-panel" aria-labelledby="runner-evidence-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="runner-evidence-title">Evidencias de calidad y seguridad</h2>
          <p className="chaski-panel-subtitle">
            Paquetes sellados de ejecuciones verificadas. Cada descarga valida
            su integridad SHA-256 antes de entregarse.
          </p>
        </div>
        <span className="chaski-badge chaski-badge--ok">REAL_LOCAL</span>
      </div>

      {error && (
        <p role="alert" className="chaski-alert chaski-alert--danger">
          No se pudo consultar la evidencia real.
        </p>
      )}
      {message && (
        <p role="status" className="chaski-alert chaski-alert--ok">
          {message}
        </p>
      )}

      {Boolean(value?.length) && (
        <ul className="chaski-list">
          {value?.map(run => (
            <li key={run.job_id} className="chaski-list-item">
              <div className="chaski-list-main">
                <span
                  className={`chaski-badge ${
                    run.decision === 'PASS'
                      ? 'chaski-badge--ok'
                      : 'chaski-badge--danger'
                  }`}
                >
                  {run.decision}
                </span>
                <span>
                  <strong>{run.outcome}</strong>
                </span>
                <span>
                  SHA{' '}
                  <code className="chaski-code">{run.sha.slice(0, 12)}</code>
                </span>
              </div>
              <div className="chaski-actions">
                <button
                  type="button"
                  className="chaski-btn chaski-btn--sm"
                  onClick={() => archive(run.job_id)}
                >
                  Descargar ZIP {run.job_id.slice(0, 8)}
                </button>
                <button
                  type="button"
                  className="chaski-btn chaski-btn--ghost chaski-btn--sm"
                  onClick={() => archive(run.job_id, true)}
                >
                  Descargar recibo {run.job_id.slice(0, 8)}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!error && !value?.length && (
        <p className="chaski-empty">
          Aún no hay paquetes de evidencia sellados disponibles.
        </p>
      )}
    </section>
  );
}
