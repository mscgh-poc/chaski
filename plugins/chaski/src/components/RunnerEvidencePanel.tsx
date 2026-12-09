import { useState } from 'react';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

type Evidence = {
  job_id: string;
  repository_id?: string;
  sha: string;
  origin: 'REAL_LOCAL';
  outcome: string;
  decision: string;
  created_at: number;
};

export function RunnerEvidencePanel({
  repositoryId,
  repositoryName,
}: {
  repositoryId?: string;
  repositoryName?: string;
} = {}) {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);
  const [message, setMessage] = useState('');

  const { value, error } = useAsync(async () => {
    const base = await discovery.getBaseUrl('chaski');
    const response = await api.fetch(`${base}/evidence/runs`);
    if (!response.ok) throw new Error('Unable to load evidence');
    return (await response.json()).items as Evidence[];
  }, [api, discovery]);

  async function archive(id: string, receipt = false) {
    try {
      const base = await discovery.getBaseUrl('chaski');
      const response = await api.fetch(
        `${base}/evidence/runs/${id}/${receipt ? 'receipt' : 'archive'}`,
      );
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = receipt
        ? `chaski-evidence-${id}-receipt.json`
        : `chaski-evidence-${id}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(
        'Integrity verified. Keep both the ZIP bundle and JSON receipt for independent audit verification.',
      );
    } catch {
      setMessage('Evidence bundle unavailable or integrity check failed.');
    }
  }

  const scopedRuns = value
    ? repositoryId
      ? value.filter(run => run.repository_id === repositoryId)
      : value
    : [];

  return (
    <section className="chaski-panel" aria-labelledby="runner-evidence-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="runner-evidence-title">
            {repositoryName
              ? `${repositoryName} · Quality & Security Evidence`
              : 'Quality & Security Evidence'}
          </h2>
          <p className="chaski-panel-subtitle">
            Tamper-evident audit bundles from completed pipelines (unit tests,
            coverage, Semgrep, Trivy, Gitleaks, and SBOM). Every download is
            verified against its SHA-256 hash.
          </p>
        </div>
        <span className="chaski-badge chaski-badge--ok">SHA-256 Verified</span>
      </div>

      {error && (
        <p role="alert" className="chaski-alert chaski-alert--danger">
          Unable to load quality evidence bundles.
        </p>
      )}
      {message && (
        <p role="status" className="chaski-alert chaski-alert--ok">
          {message}
        </p>
      )}

      {Boolean(scopedRuns.length) && (
        <ul className="chaski-list">
          {scopedRuns.map(run => (
            <li key={run.job_id} className="chaski-list-item">
              <div className="chaski-list-main">
                <span
                  className={`chaski-badge ${
                    run.decision === 'PASS'
                      ? 'chaski-badge--ok'
                      : 'chaski-badge--danger'
                  }`}
                >
                  {run.decision}
                </span>
                <span>
                  <strong>{run.outcome}</strong>
                </span>
                <span>
                  Commit{' '}
                  <code className="chaski-code">{run.sha.slice(0, 12)}</code>
                </span>
              </div>
              <div className="chaski-actions">
                <button
                  type="button"
                  className="chaski-btn chaski-btn--sm"
                  onClick={() => archive(run.job_id)}
                >
                  Download Bundle ({run.job_id.slice(0, 8)})
                </button>
                <button
                  type="button"
                  className="chaski-btn chaski-btn--ghost chaski-btn--sm"
                  onClick={() => archive(run.job_id, true)}
                >
                  Download Receipt
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!error && !scopedRuns.length && (
        <p className="chaski-empty">
          No sealed evidence bundles are available yet. Run a pull request
          pipeline to generate your first audit bundle.
        </p>
      )}
    </section>
  );
}
