import { useState } from 'react';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

type Repository = {
  id: string;
  name: string;
  remoteUrl: string;
  commitSha: string;
  visibility: string;
};
type Protection = {
  status: string;
  reason: string;
  checkedAt?: string;
  qualityGate?: string;
};

function protectionBadgeClass(status: string): string {
  if (status === 'VERIFIED') return 'chaski-badge--ok';
  if (status === 'CONSULTANDO' || status === 'PENDING') {
    return 'chaski-badge--warn';
  }
  return 'chaski-badge--danger';
}

export function RepositoriesPanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [cursor, setCursor] = useState<string>();
  const [checks, setChecks] = useState<Record<string, Protection>>({});
  const { value, loading, error } = useAsync(async () => {
    const base = await discovery.getBaseUrl('chaski');
    const response = await api.fetch(
      `${base}/repositories${
        cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
      }`,
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as {
      items: Repository[];
      nextCursor: string | null;
    };
  }, [api, discovery, cursor]);

  async function check(id: string) {
    setChecks(previous => ({
      ...previous,
      [id]: { status: 'CONSULTANDO', reason: 'Consultando reglas en GitHub…' },
    }));
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(`${base}/repositories/${id}/protection`);
      if (!response.ok) throw new Error('No se pudo consultar la protección.');
      const result = await response.json();
      setChecks(previous => ({ ...previous, [id]: result }));
    } catch {
      setChecks(previous => ({
        ...previous,
        [id]: {
          status: 'UNAVAILABLE',
          reason: 'No se pudo consultar la protección. Vuelve a intentarlo.',
        },
      }));
    }
  }

  return (
    <section className="chaski-panel" aria-labelledby="chaski-repositories-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="chaski-repositories-title">Repositorios publicados</h2>
          <p className="chaski-panel-subtitle">
            Servicios publicados en GitHub bajo tu alcance y estado de
            protección de su rama principal.
          </p>
        </div>
        <div className="chaski-actions">
          {cursor && (
            <button
              type="button"
              className="chaski-btn chaski-btn--sm"
              onClick={() => setCursor(undefined)}
            >
              Primera página
            </button>
          )}
          {value?.nextCursor && (
            <button
              type="button"
              className="chaski-btn chaski-btn--sm"
              onClick={() => setCursor(value.nextCursor!)}
            >
              Más repositorios
            </button>
          )}
        </div>
      </div>

      {loading && <p className="chaski-field-hint">Cargando repositorios…</p>}
      {error && (
        <p className="chaski-alert chaski-alert--danger" role="alert">
          No se pudieron consultar tus repositorios.
        </p>
      )}
      {value?.items.length === 0 && (
        <p className="chaski-empty">
          Aún no tienes publicaciones accesibles. Crea un servicio desde{' '}
          <a href="/create">Plantillas</a> para registrarlo automáticamente.
        </p>
      )}

      {Boolean(value?.items.length) && (
        <div className="chaski-repo-grid">
          {value?.items.map(repo => {
            const checkResult = checks[repo.id];
            return (
              <article className="chaski-card" key={repo.id}>
                <h3>
                  <a href={repo.remoteUrl} target="_blank" rel="noreferrer">
                    {repo.name}
                  </a>
                </h3>
                <p className="chaski-meta">
                  <span className="chaski-badge">
                    {repo.visibility === 'public'
                      ? 'Público'
                      : 'Privado histórico'}
                  </span>
                  <span>
                    SHA <code className="chaski-code">{repo.commitSha.slice(0, 12)}</code>
                  </span>
                </p>
                <div className="chaski-actions">
                  <button
                    type="button"
                    className="chaski-btn chaski-btn--sm"
                    disabled={checkResult?.status === 'CONSULTANDO'}
                    onClick={() => check(repo.id)}
                  >
                    Consultar protección de {repo.name}
                  </button>
                </div>
                {checkResult && (
                  <div aria-live="polite" className="chaski-alert">
                    <div className="chaski-meta">
                      <strong
                        className={`chaski-badge ${protectionBadgeClass(
                          checkResult.status,
                        )}`}
                      >
                        {checkResult.status}
                      </strong>
                      {checkResult.checkedAt && (
                        <span>
                          Comprobado:{' '}
                          {new Date(checkResult.checkedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <p style={{ margin: '6px 0 0' }}>{checkResult.reason}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
