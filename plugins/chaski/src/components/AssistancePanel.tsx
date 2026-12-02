import { useState } from 'react';
import useAsync from 'react-use/esm/useAsync';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';

export function AssistancePanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [context, setContext] = useState('');
  const [manifests, setManifests] = useState('[]');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] = useState<string[]>([]);
  const [image, setImage] = useState('');
  const [planKey, setPlanKey] = useState(() => crypto.randomUUID());
  const repositories = useAsync(async () => {
    const response = await api.fetch(
      `${await discovery.getBaseUrl('chaski')}/repositories`,
    );
    if (!response.ok) return [];
    return (await response.json()).items as { id: string; name: string }[];
  }, [api, discovery]);
  async function invoke(route: string, body: unknown) {
    setBusy(true);
    try {
      const response = await api.fetch(
        `${await discovery.getBaseUrl('chaski')}/${route}`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'Idempotency-Key': planKey,
          },
          body: JSON.stringify(body),
        },
      );
      const data = await response.json();
      setResult(
        response.ok
          ? JSON.stringify(data, null, 2)
          : data.message ?? 'Solicitud rechazada',
      );
    } catch {
      setResult('No se pudo completar la solicitud.');
    } finally {
      setBusy(false);
    }
  }
  function validate() {
    try {
      invoke('operations/validate-manifests', {
        manifests: JSON.parse(manifests),
      });
    } catch {
      setResult('Escribe una lista JSON válida de manifiestos.');
    }
  }
  return (
    <section aria-labelledby="assistance-title">
      <h2 id="assistance-title">Chaski Fix y revisión de manifiestos</h2>
      <p>
        Propuestas para revisión humana. No aplican parches, crean PR ni
        despliegan recursos.
      </p>
      <label>
        Contexto de código sin secretos{' '}
        <textarea
          value={context}
          maxLength={8000}
          onChange={e => setContext(e.target.value)}
        />
      </label>{' '}
      <button
        disabled={busy || !context.trim()}
        onClick={() => invoke('fix/proposals', { provider: 'ollama', context })}
      >
        Solicitar propuesta a Ollama local
      </button>{' '}
      <button
        disabled={busy}
        onClick={() => invoke('fix/proposals', { provider: 'fixture' })}
      >
        Ver ejemplo SIMULATED
      </button>
      <p>
        La revisión estática requiere operador; no es un admission controller ni
        ejecuta OPA.
      </p>
      <label>
        Manifiestos Kubernetes (lista JSON){' '}
        <textarea
          value={manifests}
          onChange={e => setManifests(e.target.value)}
        />
      </label>{' '}
      <button disabled={busy} onClick={validate}>
        Validar manifiestos
      </button>
      <h3>Plan de mantenimiento · solo lectura de repositorios</h3>
      <p>
        Guarda una selección con su SHA actual. La ejecución de campañas y
        creación de PR están pendientes.
      </p>
      {repositories.value?.map(repo => (
        <label key={repo.id}>
          <input
            type="checkbox"
            checked={targets.includes(repo.id)}
            onChange={e => {
              setTargets(current =>
                e.target.checked
                  ? [...current, repo.id]
                  : current.filter(id => id !== repo.id),
              );
              setPlanKey(crypto.randomUUID());
            }}
          />
          {repo.name}{' '}
        </label>
      ))}
      <label>
        Imagen objetivo fijada por digest{' '}
        <input
          value={image}
          onChange={e => {
            setImage(e.target.value);
            setPlanKey(crypto.randomUUID());
          }}
          placeholder="node@sha256:…"
        />
      </label>{' '}
      <button
        disabled={busy || !targets.length || !image}
        onClick={() =>
          invoke('operations/campaign-plans', { repositoryIds: targets, image })
        }
      >
        Guardar plan sin ejecutar
      </button>
      <pre
        aria-live="polite"
        style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
      >
        {result}
      </pre>
    </section>
  );
}
