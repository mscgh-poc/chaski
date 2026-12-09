import { useEffect, useState } from 'react';
import { Progress } from '@backstage/core-components';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import { Container } from '@backstage/ui';
import useAsync from 'react-use/esm/useAsync';
import { RepositoriesPanel } from './RepositoriesPanel';
import { EnginePanel } from './EnginePanel';
import { PullRequestReviewPanel } from './PullRequestReviewPanel';
import { RunnerEvidencePanel } from './RunnerEvidencePanel';
import { AssistancePanel } from './AssistancePanel';
import { MetricsPanel } from './MetricsPanel';

type Capabilities = {
  service: 'chaski';
  mode: string;
  database: 'ready';
  status: 'ready';
};

type RepoSummary = {
  id: string;
  name: string;
  remoteUrl: string;
};

type WorkspaceTab =
  | 'repositories'
  | 'reviews'
  | 'activity'
  | 'evidence'
  | 'metrics'
  | 'operations';

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'repositories', label: 'Repositories' },
  { id: 'reviews', label: 'Pull Requests' },
  { id: 'activity', label: 'Activity & Deployments' },
  { id: 'evidence', label: 'Quality Evidence' },
  { id: 'metrics', label: 'Delivery Metrics' },
  { id: 'operations', label: 'Operations' },
];

export const ChaskiHomePage = () => {
  const discoveryApi = useApi(discoveryApiRef);
  const fetchApi = useApi(fetchApiRef);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('repositories');
  const [selectedRepo, setSelectedRepo] = useState<RepoSummary | null>(null);

  useEffect(() => {
    document.title = selectedRepo
      ? `${selectedRepo.name} · Chaski`
      : 'Chaski · Internal Developer Platform';
  }, [selectedRepo]);

  const { value, loading, error } = useAsync(async () => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const response = await fetch(`${baseUrl}/capabilities`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as Capabilities;
  }, [discoveryApi]);

  const repoList = useAsync(async () => {
    try {
      const baseUrl = await discoveryApi.getBaseUrl('chaski');
      const response = await fetchApi.fetch(`${baseUrl}/repositories`);
      if (!response.ok) return [];
      const data = await response.json();
      return (data.items ?? []) as RepoSummary[];
    } catch {
      return [];
    }
  }, [discoveryApi, fetchApi]);

  function openRepository(repo: RepoSummary) {
    setSelectedRepo(repo);
    setActiveTab('reviews');
  }

  return (
    <div className="chaski-home">
      <Container>
        <div className="chaski-workspace">
          <header
            className="chaski-topbar"
            aria-labelledby="chaski-welcome-title"
          >
            <div className="chaski-topbar-copy">
              <h1 id="chaski-welcome-title">
                {selectedRepo
                  ? `${selectedRepo.name} · Repository Workspace`
                  : 'Chaski · Operations Workspace'}
              </h1>
              <p>
                {selectedRepo
                  ? 'Viewing pull requests, pipelines, deployments, and verified security evidence scoped exclusively to this repository.'
                  : 'Select a repository to inspect its pull requests, deployments, and quality evidence, or browse platform-wide operations.'}
              </p>
            </div>
            <div className="chaski-topbar-actions">
              {selectedRepo && (
                <button
                  type="button"
                  className="chaski-btn"
                  onClick={() => {
                    setSelectedRepo(null);
                    setActiveTab('repositories');
                  }}
                >
                  All Repositories
                </button>
              )}
              <a className="chaski-btn chaski-btn--primary" href="/create">
                Create Service
              </a>
              <a className="chaski-btn" href="/catalog">
                Browse Catalog
              </a>
            </div>
          </header>

          <section
            className="chaski-platform-strip"
            aria-labelledby="chaski-platform-status-title"
          >
            <h2 id="chaski-platform-status-title">Platform Status</h2>
            {loading && <Progress />}
            {error && (
              <p role="alert" className="chaski-alert chaski-alert--danger">
                Unable to reach the Chaski backend. Verify that the backend
                service and PostgreSQL are running.
              </p>
            )}
            {value && (
              <dl className="chaski-status-inline">
                <div className="chaski-status-pill">
                  <dt>Environment</dt>
                  <dd>{value.mode}</dd>
                </div>
                <div className="chaski-status-pill">
                  <dt>Database</dt>
                  <dd>
                    <span
                      className={`chaski-badge ${
                        value.database === 'ready'
                          ? 'chaski-badge--ok'
                          : 'chaski-badge--danger'
                      }`}
                    >
                      {value.database === 'ready' ? 'Available' : 'Unavailable'}
                    </span>
                  </dd>
                </div>
                <div className="chaski-status-pill">
                  <dt>Service</dt>
                  <dd>
                    <span
                      className={`chaski-badge ${
                        value.status === 'ready'
                          ? 'chaski-badge--ok'
                          : 'chaski-badge--danger'
                      }`}
                    >
                      {value.status === 'ready' ? 'Ready' : 'Unavailable'}
                    </span>
                  </dd>
                </div>
              </dl>
            )}
            {Boolean(repoList.value?.length) && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.825rem',
                  fontWeight: 600,
                }}
              >
                <span>Repository Scope:</span>
                <select
                  className="chaski-select"
                  style={{ width: 'auto', minHeight: 34, padding: '4px 10px' }}
                  value={selectedRepo?.id ?? ''}
                  onChange={e => {
                    const id = e.target.value;
                    if (!id) {
                      setSelectedRepo(null);
                    } else {
                      const found = repoList.value?.find(r => r.id === id);
                      if (found) setSelectedRepo(found);
                    }
                  }}
                >
                  <option value="">All Repositories</option>
                  {repoList.value?.map(repo => (
                    <option key={repo.id} value={repo.id}>
                      {repo.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>

          <div
            className="chaski-tabs"
            role="tablist"
            aria-label="Operations workspace views"
          >
            {TABS.map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`chaski-tab-${tab.id}`}
                aria-selected={activeTab === tab.id}
                aria-controls={`chaski-panel-${tab.id}`}
                className="chaski-tab"
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            role="tabpanel"
            id={`chaski-panel-${activeTab}`}
            aria-labelledby={`chaski-tab-${activeTab}`}
          >
            {activeTab === 'repositories' && (
              <RepositoriesPanel
                selectedRepositoryId={selectedRepo?.id}
                onSelectRepository={openRepository}
              />
            )}
            {activeTab === 'reviews' && (
              <PullRequestReviewPanel
                repositoryId={selectedRepo?.id}
                repositoryName={selectedRepo?.name}
              />
            )}
            {activeTab === 'activity' && (
              <EnginePanel
                repositoryId={selectedRepo?.id}
                repositoryName={selectedRepo?.name}
              />
            )}
            {activeTab === 'evidence' && (
              <RunnerEvidencePanel
                repositoryId={selectedRepo?.id}
                repositoryName={selectedRepo?.name}
              />
            )}
            {activeTab === 'metrics' && <MetricsPanel />}
            {activeTab === 'operations' && <AssistancePanel />}
          </div>
        </div>
      </Container>
    </div>
  );
};
