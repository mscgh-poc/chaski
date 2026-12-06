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
  const [lastPlanId, setLastPlanId] = useState('');
  const [fixRepoId, setFixRepoId] = useState('');
  const [fixBaseSha, setFixBaseSha] = useState('');
  const [fixTargetBranch, setFixTargetBranch] = useState('main');
  const [lastProposal, setLastProposal] = useState<{
    provider: 'ollama' | 'fixture';
    diff: string;
    explanation?: string;
  } | null>(null);
  const [secretService, setSecretService] = useState('');
  const repositories = useAsync(async () => {
    const response = await api.fetch(
      `${await discovery.getBaseUrl('chaski')}/repositories`,
    );
    if (!response.ok) return [];
    return (await response.json()).items as {
      id: string;
      name: string;
      commitSha?: string;
    }[];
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
      if (response.ok) {
        if (
          route === 'fix/proposals' &&
          typeof data.diff === 'string' &&
          (data.provider === 'ollama' || data.provider === 'fixture')
        ) {
          setLastProposal({
            provider: data.provider,
            diff: data.diff,
            explanation: data.explanation,
          });
        }
        if (route === 'operations/campaign-plans' && typeof data.id === 'string') {
          setLastPlanId(data.id);
        }
      }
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
        Propuestas para revisión humana. La aplicación crea una rama{' '}
        <code>chaski/fix/&lt;id&gt;</code> y un PR borrador sin automerge.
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
      {lastProposal && (
        <div style={{ marginTop: 8 }}>
          <label>
            Repositorio objetivo{' '}
            <select
              value={fixRepoId}
              onChange={e => {
                const id = e.target.value;
                setFixRepoId(id);
                const match = repositories.value?.find(r => r.id === id);
                if (match?.commitSha) setFixBaseSha(match.commitSha);
              }}
            >
              <option value="">Selecciona repositorio…</option>
              {repositories.value?.map(repo => (
                <option key={repo.id} value={repo.id}>
                  {repo.name}
                </option>
              ))}
            </select>
          </label>{' '}
          <label>
            SHA base{' '}
            <input
              value={fixBaseSha}
              onChange={e => setFixBaseSha(e.target.value)}
              placeholder="40 hex"
            />
          </label>{' '}
          <label>
            Rama destino{' '}
            <input
              value={fixTargetBranch}
              onChange={e => setFixTargetBranch(e.target.value)}
            />
          </label>{' '}
          <button
            disabled={busy || !fixRepoId || !fixBaseSha}
            onClick={() =>
              invoke('fix/apply', {
                repositoryId: fixRepoId,
                baseSha: fixBaseSha,
                targetBranch: fixTargetBranch,
                diff: lastProposal.diff,
                provider: lastProposal.provider,
                explanation: lastProposal.explanation,
              })
            }
          >
            Aplicar propuesta en PR borrador
          </button>
        </div>
      )}
      <p>
        La revisión estática requiere operador; no es un admission controller.
        Las políticas OPA/Conftest se validan con <code>iac-policy-smoke.ps1</code>.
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
      <h3>Plan de mantenimiento · campaña secuencial y rotación local</h3>
      <p>
        Guarda una selección con su SHA actual y ejecútala secuencialmente
        (concurrencia 1, PR borrador por repo, sin automerge).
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
        Guardar plan de campaña
      </button>{' '}
      <button
        disabled={busy || !lastPlanId}
        onClick={() =>
          invoke(`operations/campaign-plans/${lastPlanId}/execute`, {})
        }
      >
        Ejecutar campaña secuencial
      </button>
      <div style={{ marginTop: 8 }}>
        <label>
          Servicio para rotar credencial local{' '}
          <input
            value={secretService}
            onChange={e => setSecretService(e.target.value)}
            placeholder="chaski-demo-…"
          />
        </label>{' '}
        <button
          disabled={busy || !secretService.trim()}
          onClick={() =>
            invoke('operations/secrets/rotate', {
              serviceName: secretService.trim(),
            })
          }
        >
          Rotar credencial local
        </button>
      </div>
      <pre
        aria-live="polite"
        style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
      >
        {result}
      </pre>
    </section>
  );
}
