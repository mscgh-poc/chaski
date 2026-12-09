import { useState } from 'react';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

export function SimulationPanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [revision, setRevision] = useState(0);
  const [repositoryId, setRepositoryId] = useState('');
  const [scenario, setScenario] = useState('success');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<{
    key: string;
    repositoryId: string;
    scenario: string;
  }>();

  const { value, error } = useAsync(async () => {
    const base = await discovery.getBaseUrl('chaski');
    const [repos, runs] = await Promise.all([
      api.fetch(`${base}/repositories`),
      api.fetch(`${base}/simulations`),
    ]);
    if (!repos.ok || !runs.ok) throw new Error('Consulta fallida');
    return {
      repos: (await repos.json()).items as { id: string; name: string }[],
      runs: (await runs.json()).items as {
        id: string;
        scenario: string;
        decision: string;
      }[],
    };
  }, [api, discovery, revision]);

  async function execute() {
    const selected = repositoryId || value?.repos[0]?.id;
    if (!selected) return;
    const request =
      pending &&
      pending.repositoryId === selected &&
      pending.scenario === scenario
        ? pending
        : { key: crypto.randomUUID(), repositoryId: selected, scenario };
    setPending(request);
    setBusy(true);
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(`${base}/simulations`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': request.key,
        },
        body: JSON.stringify({ repositoryId: selected, scenario }),
      });
      if (!response.ok) throw new Error();
      setMessage('Escenario simulado guardado. No aprueba calidad real.');
      setPending(undefined);
      setRevision(r => r + 1);
    } catch {
      setMessage(
        'No se pudo completar. Reintenta con los mismos datos; se conservará la clave.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function evidence(id: string) {
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(`${base}/simulations/${id}/evidence`);
      if (!response.ok) throw new Error();
      const data = await response.json();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `SIMULATED-${id}-manifest.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Integridad verificada; manifiesto SIMULATED descargado.');
    } catch {
      setMessage('Evidencia no disponible o integridad inválida.');
    }
  }

  async function archive(id: string) {
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(`${base}/simulations/${id}/archive`);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SIMULATED-${id}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(
        'ZIP descargado. Descarga también el manifiesto: contiene el hash externo para verificar el ZIP.',
      );
    } catch {
      setMessage(
        'ZIP no disponible: comprueba permisos, integridad o retención.',
      );
    }
  }

  return (
    <section
      className="chaski-panel chaski-panel--sandbox"
      aria-labelledby="simulation-title"
    >
      <div className="chaski-panel-header">
        <div>
          <h2 id="simulation-title">Simulador de calidad · SIMULATED</h2>
          <p className="chaski-panel-subtitle">
            Ejecuta escenarios controlados para ensayar flujos de verificación.
            No reemplaza controles reales ni autoriza despliegues.
          </p>
        </div>
        <span className="chaski-badge chaski-badge--sim">SIMULATED</span>
      </div>

      {error && (
        <p className="chaski-alert chaski-alert--danger" role="alert">
          No se pudo cargar el simulador.
        </p>
      )}

      <div className="chaski-form-row">
        <label className="chaski-field chaski-field--grow">
          <span className="chaski-field-label">Repositorio</span>
          <select
            className="chaski-select"
            value={repositoryId || value?.repos[0]?.id || ''}
            onChange={e => setRepositoryId(e.target.value)}
          >
            {value?.repos.map(r => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="chaski-field">
          <span className="chaski-field-label">Escenario</span>
          <select
            className="chaski-select"
            value={scenario}
            onChange={e => setScenario(e.target.value)}
          >
            <option value="success">Éxito simulado</option>
            <option value="failure">Fallo simulado</option>
            <option value="error">Error simulado</option>
          </select>
        </label>
        <button
          type="button"
          className="chaski-btn"
          disabled={busy || !value?.repos.length}
          onClick={execute}
        >
          Ejecutar simulación
        </button>
      </div>

      {message && (
        <p role="status" className="chaski-alert">
          {message}
        </p>
      )}

      {Boolean(value?.runs.length) && (
        <ul className="chaski-list">
          {value?.runs.map(run => (
            <li key={run.id} className="chaski-list-item">
              <div className="chaski-list-main">
                <span className="chaski-badge chaski-badge--sim">SIMULATED</span>
                <span>{run.scenario}</span>
                <strong>{run.decision}</strong>
              </div>
              <div className="chaski-actions">
                <button
                  type="button"
                  className="chaski-btn chaski-btn--sm"
                  onClick={() => evidence(run.id)}
                >
                  Verificar y descargar manifiesto {run.id.slice(0, 8)}
                </button>
                <button
                  type="button"
                  className="chaski-btn chaski-btn--ghost chaski-btn--sm"
                  onClick={() => archive(run.id)}
                >
                  Descargar ZIP {run.id.slice(0, 8)}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
