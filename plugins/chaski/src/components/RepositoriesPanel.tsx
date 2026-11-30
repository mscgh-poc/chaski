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
      [id]: { status: 'CONSULTANDO', reason: 'Consultando GitHub…' },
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
    <section aria-labelledby="chaski-repositories-title">
      <h2 id="chaski-repositories-title">Repositorios publicados</h2>
      {loading && <p>Cargando repositorios…</p>}
      {error && <p>No se pudieron consultar tus repositorios.</p>}
      {value?.items.length === 0 && (
        <p>
          Aún no tienes publicaciones accesibles. Crea un servicio desde las
          plantillas.
        </p>
      )}
      <div className="chaski-status-grid">
        {value?.items.map(repo => (
          <article className="chaski-status-card" key={repo.id}>
            <h3>
              <a href={repo.remoteUrl} target="_blank" rel="noreferrer">
                {repo.name}
              </a>
            </h3>
            <p>
              {repo.visibility === 'public' ? 'Público' : 'Privado histórico'} ·
              SHA <code>{repo.commitSha.slice(0, 12)}</code>
            </p>
            <button
              type="button"
              disabled={checks[repo.id]?.status === 'CONSULTANDO'}
              onClick={() => check(repo.id)}
            >
              Consultar protección de {repo.name}
            </button>
            {checks[repo.id] && (
              <div aria-live="polite">
                <strong>{checks[repo.id].status}</strong>
                <p>{checks[repo.id].reason}</p>
                {checks[repo.id].checkedAt && (
                  <small>
                    Comprobado:{' '}
                    {new Date(checks[repo.id].checkedAt!).toLocaleString()}
                  </small>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      {cursor && (
        <button type="button" onClick={() => setCursor(undefined)}>
          Primera página
        </button>
      )}
      {value?.nextCursor && (
        <button type="button" onClick={() => setCursor(value.nextCursor!)}>
          Más repositorios
        </button>
      )}
    </section>
  );
}
