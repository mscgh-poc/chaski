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
  if (status === 'CHECKING' || status === 'PENDING') {
    return 'chaski-badge--warn';
  }
  return 'chaski-badge--danger';
}

export function RepositoriesPanel({
  selectedRepositoryId,
  onSelectRepository,
}: {
  selectedRepositoryId?: string;
  onSelectRepository?: (repo: {
    id: string;
    name: string;
    remoteUrl: string;
  }) => void;
} = {}) {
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
      [id]: { status: 'CHECKING', reason: 'Querying GitHub branch protection…' },
    }));
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(`${base}/repositories/${id}/protection`);
      if (!response.ok) throw new Error('Unable to check branch protection.');
      const result = await response.json();
      setChecks(previous => ({ ...previous, [id]: result }));
    } catch {
      setChecks(previous => ({
        ...previous,
        [id]: {
          status: 'UNAVAILABLE',
          reason: 'Unable to query branch protection. Please try again.',
        },
      }));
    }
  }

  return (
    <section className="chaski-panel" aria-labelledby="chaski-repositories-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="chaski-repositories-title">Published Repositories</h2>
          <p className="chaski-panel-subtitle">
            Managed GitHub repositories within your team scope and live branch
            protection verification.
          </p>
        </div>
        <div className="chaski-actions">
          {cursor && (
            <button
              type="button"
              className="chaski-btn chaski-btn--sm"
              onClick={() => setCursor(undefined)}
            >
              First Page
            </button>
          )}
          {value?.nextCursor && (
            <button
              type="button"
              className="chaski-btn chaski-btn--sm"
              onClick={() => setCursor(value.nextCursor!)}
            >
              More Repositories
            </button>
          )}
        </div>
      </div>

      {loading && <p className="chaski-field-hint">Loading repositories…</p>}
      {error && (
        <p className="chaski-alert chaski-alert--danger" role="alert">
          Unable to load your repositories.
        </p>
      )}
      {value?.items.length === 0 && (
        <p className="chaski-empty">
          No published repositories found yet. Use{' '}
          <a href="/create">Create Service</a> to scaffold and publish your
          first repository.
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
                    {repo.visibility === 'public' ? 'Public' : 'Private'}
                  </span>
                  <span>
                    Commit{' '}
                    <code className="chaski-code">
                      {repo.commitSha.slice(0, 12)}
                    </code>
                  </span>
                </p>
                <div className="chaski-actions">
                  {onSelectRepository && (
                    <button
                      type="button"
                      className={`chaski-btn chaski-btn--sm ${
                        selectedRepositoryId === repo.id
                          ? 'chaski-btn--primary'
                          : 'chaski-btn--primary'
                      }`}
                      onClick={() =>
                        onSelectRepository({
                          id: repo.id,
                          name: repo.name,
                          remoteUrl: repo.remoteUrl,
                        })
                      }
                    >
                      Open Repository →
                    </button>
                  )}
                  <button
                    type="button"
                    className="chaski-btn chaski-btn--sm"
                    disabled={checkResult?.status === 'CHECKING'}
                    onClick={() => check(repo.id)}
                  >
                    Check Branch Protection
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
                          Checked:{' '}
                          {new Date(checkResult.checkedAt).toLocaleString(
                            'en-US',
                          )}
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
