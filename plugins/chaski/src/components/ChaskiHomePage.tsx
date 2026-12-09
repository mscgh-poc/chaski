import { useEffect, useState } from 'react';
import { Progress } from '@backstage/core-components';
import { discoveryApiRef, useApi } from '@backstage/frontend-plugin-api';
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
  { id: 'operations', label: 'Remediation & Ops' },
];

export const ChaskiHomePage = () => {
  const discoveryApi = useApi(discoveryApiRef);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('repositories');

  useEffect(() => {
    document.title = 'Chaski · Internal Developer Platform';
  }, []);

  const { value, loading, error } = useAsync(async () => {
    const baseUrl = await discoveryApi.getBaseUrl('chaski');
    const response = await fetch(`${baseUrl}/capabilities`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as Capabilities;
  }, [discoveryApi]);

  return (
    <div className="chaski-home">
      <Container>
        <div className="chaski-workspace">
          <header
            className="chaski-topbar"
            aria-labelledby="chaski-welcome-title"
          >
            <div className="chaski-topbar-copy">
              <h1 id="chaski-welcome-title">Chaski · Operations Workspace</h1>
              <p>
                Manage repositories, review pull requests, track pipelines and
                deployments, download verified security evidence, and run guided
                operations from one portal.
              </p>
            </div>
            <div className="chaski-topbar-actions">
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
            {activeTab === 'repositories' && <RepositoriesPanel />}
            {activeTab === 'reviews' && <PullRequestReviewPanel />}
            {activeTab === 'activity' && <EnginePanel />}
            {activeTab === 'evidence' && <RunnerEvidencePanel />}
            {activeTab === 'metrics' && <MetricsPanel />}
            {activeTab === 'operations' && <AssistancePanel />}
          </div>
        </div>
      </Container>
    </div>
  );
};
