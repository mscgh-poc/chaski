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

  async function archive(id: string) {
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(`${base}/evidence/runs/${id}/archive`);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `REAL_LOCAL-${id}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('ZIP REAL_LOCAL descargado tras verificar su integridad.');
    } catch {
      setMessage('Evidencia no disponible o integridad inválida.');
    }
  }

  return (
    <section aria-labelledby="runner-evidence-title">
      <h2 id="runner-evidence-title">Evidencia real del runner · REAL_LOCAL</h2>
      <p>
        Bundles de ejecuciones locales reales. Cada ZIP se verifica antes de
        descargarlo.
      </p>
      {error && <p role="alert">No se pudo consultar la evidencia real.</p>}
      <p role="status">{message}</p>
      {value?.length ? (
        <ul>
          {value.map(run => (
            <li key={run.job_id}>
              REAL_LOCAL · {run.outcome} · gate {run.decision} · SHA{' '}
              {run.sha.slice(0, 12)}{' '}
              <button onClick={() => archive(run.job_id)}>
                Descargar ZIP {run.job_id.slice(0, 8)}
              </button>{' '}
            </li>
          ))}
        </ul>
      ) : !error ? (
        <p>No hay bundles reales sellados disponibles.</p>
      ) : null}
    </section>
  );
}
