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
        if (
          route === 'operations/campaign-plans' &&
          typeof data.id === 'string'
        ) {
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
    <section className="chaski-panel" aria-labelledby="assistance-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="assistance-title">Chaski Fix y revisión de manifiestos</h2>
          <p className="chaski-panel-subtitle">
            Remediación asistida para revisión humana (crea una rama{' '}
            <code className="chaski-code">chaski/fix/&lt;id&gt;</code> y un PR
            borrador sin automerge), validación estática de manifiestos y
            operaciones de mantenimiento.
          </p>
        </div>
      </div>

      <div className="chaski-subgrid">
        <div className="chaski-subblock">
          <h3>Remediación asistida (Chaski Fix)</h3>
          <label className="chaski-field">
            <span className="chaski-field-label">
              Contexto de código sin secretos ({context.length}/8000)
            </span>
            <textarea
              className="chaski-textarea"
              value={context}
              maxLength={8000}
              placeholder="Pega el fragmento de código o hallazgo de seguridad que deseas analizar…"
              onChange={e => setContext(e.target.value)}
            />
          </label>
          <div className="chaski-actions">
            <button
              type="button"
              className="chaski-btn chaski-btn--primary"
              disabled={busy || !context.trim()}
              onClick={() =>
                invoke('fix/proposals', { provider: 'ollama', context })
              }
            >
              Solicitar propuesta a Ollama local
            </button>
            <button
              type="button"
              className="chaski-btn chaski-btn--ghost chaski-btn--sm"
              disabled={busy}
              onClick={() => invoke('fix/proposals', { provider: 'fixture' })}
            >
              Ver ejemplo SIMULATED
            </button>
          </div>
          {!context.trim() && (
            <p className="chaski-field-hint">
              Agrega un fragmento de contexto arriba para habilitar la consulta
              al modelo local.
            </p>
          )}

          {lastProposal && (
            <div className="chaski-form-row">
              <label className="chaski-field chaski-field--grow">
                <span className="chaski-field-label">Repositorio objetivo</span>
                <select
                  className="chaski-select"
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
              </label>
              <label className="chaski-field">
                <span className="chaski-field-label">SHA base</span>
                <input
                  className="chaski-input"
                  value={fixBaseSha}
                  onChange={e => setFixBaseSha(e.target.value)}
                  placeholder="40 caracteres hex"
                />
              </label>
              <label className="chaski-field">
                <span className="chaski-field-label">Rama destino</span>
                <input
                  className="chaski-input"
                  value={fixTargetBranch}
                  onChange={e => setFixTargetBranch(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="chaski-btn chaski-btn--primary"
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
        </div>

        <div className="chaski-subblock">
          <h3>Revisión estática de manifiestos</h3>
          <p className="chaski-field-hint">
            Valida una lista de manifiestos Kubernetes en formato JSON antes de
            aplicarlos (requiere rol de operador).
          </p>
          <label className="chaski-field">
            <span className="chaski-field-label">
              Manifiestos Kubernetes (lista JSON)
            </span>
            <textarea
              className="chaski-textarea"
              value={manifests}
              onChange={e => setManifests(e.target.value)}
            />
          </label>
          <div className="chaski-actions">
            <button
              type="button"
              className="chaski-btn"
              disabled={busy}
              onClick={validate}
            >
              Validar manifiestos
            </button>
          </div>
        </div>
      </div>

      <div className="chaski-subblock">
        <h3>Plan de mantenimiento · campaña secuencial y rotación local</h3>
        <p className="chaski-field-hint">
          Selecciona los repositorios a actualizar con una imagen fijada por
          digest y ejecuta la campaña secuencialmente (concurrencia 1, PR
          borrador por repositorio, sin automerge).
        </p>

        {Boolean(repositories.value?.length) && (
          <div className="chaski-checkbox-group">
            {repositories.value?.map(repo => (
              <label key={repo.id} className="chaski-checkbox">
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
                <span>{repo.name}</span>
              </label>
            ))}
          </div>
        )}

        <div className="chaski-form-row">
          <label className="chaski-field chaski-field--grow">
            <span className="chaski-field-label">
              Imagen objetivo fijada por digest
            </span>
            <input
              className="chaski-input"
              value={image}
              onChange={e => {
                setImage(e.target.value);
                setPlanKey(crypto.randomUUID());
              }}
              placeholder="node@sha256:…"
            />
          </label>
          <button
            type="button"
            className="chaski-btn chaski-btn--primary"
            disabled={busy || !targets.length || !image}
            onClick={() =>
              invoke('operations/campaign-plans', {
                repositoryIds: targets,
                image,
              })
            }
          >
            Guardar plan de campaña
          </button>
          <button
            type="button"
            className="chaski-btn"
            disabled={busy || !lastPlanId}
            onClick={() =>
              invoke(`operations/campaign-plans/${lastPlanId}/execute`, {})
            }
          >
            Ejecutar campaña secuencial
          </button>
        </div>
        {(!targets.length || !image) && (
          <p className="chaski-field-hint">
            Selecciona al menos un repositorio e ingresa una imagen con digest
            para habilitar el guardado del plan.
          </p>
        )}

        <div className="chaski-form-row" style={{ paddingTop: 8 }}>
          <label className="chaski-field chaski-field--grow">
            <span className="chaski-field-label">
              Servicio para rotar credencial local
            </span>
            <input
              className="chaski-input"
              list="chaski-known-services"
              value={secretService}
              onChange={e => setSecretService(e.target.value)}
              placeholder="Selecciona o escribe un servicio gestionado…"
            />
            <datalist id="chaski-known-services">
              {repositories.value?.map(repo => (
                <option key={repo.id} value={repo.name} />
              ))}
            </datalist>
          </label>
          <button
            type="button"
            className="chaski-btn"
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
      </div>

      {result && (
        <div>
          <div className="chaski-panel-header" style={{ marginBottom: 8 }}>
            <h3>Resultado de la operación</h3>
            <button
              type="button"
              className="chaski-btn chaski-btn--ghost chaski-btn--sm"
              onClick={() => setResult('')}
            >
              Limpiar salida
            </button>
          </div>
          <pre aria-live="polite" className="chaski-output">
            {result}
          </pre>
        </div>
      )}
    </section>
  );
}
