import { useState, ChangeEvent } from 'react';
import useAsync from 'react-use/esm/useAsync';
import {
  discoveryApiRef,
  fetchApiRef,
  useApi,
} from '@backstage/frontend-plugin-api';

type OpsSubTab = 'fix' | 'policy' | 'campaign' | 'secrets';

const APPROVED_IMAGES = [
  {
    label: 'Node 24.22.0 Hardened Alpine (recommended)',
    value:
      'node@sha256:94ee5c4529f6f83685a2292373004192a34322acab25dd6d729dc143cdee0727',
  },
  {
    label: 'Node 24.22.0 Trixie Slim (LTS)',
    value:
      'node@sha256:1111111111111111111111111111111111111111111111111111111111111111',
  },
  {
    label: 'Custom digest-pinned image…',
    value: '__custom__',
  },
];

const FIX_PRESETS = [
  {
    label: 'Add X-Content-Type-Options: nosniff header',
    prompt:
      'In src/app.ts, add an onSend hook that sets the HTTP security header "x-content-type-options: nosniff" on every response so browsers do not MIME-sniff content.',
  },
  {
    label: 'Add strict payload validation',
    prompt:
      'In src/app.ts, validate that incoming POST /items requests include a non-empty string name (max 100 chars) and return HTTP 400 with a clear error message if invalid.',
  },
  {
    label: 'Add Cache-Control: no-store on API responses',
    prompt:
      'In src/app.ts, ensure API responses include the header "cache-control: no-store" to prevent sensitive response caching.',
  },
];

const COMPLIANT_MANIFEST = JSON.stringify(
  [
    {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: 'chaski-orders-api',
        namespace: 'chaski-dev',
        labels: { 'app.kubernetes.io/name': 'chaski-orders-api' },
      },
      spec: {
        template: {
          spec: {
            securityContext: { runAsNonRoot: true, runAsUser: 1000 },
            containers: [
              {
                name: 'api',
                image:
                  'node@sha256:1111111111111111111111111111111111111111111111111111111111111111',
                securityContext: {
                  readOnlyRootFilesystem: true,
                  allowPrivilegeEscalation: false,
                  capabilities: { drop: ['ALL'] },
                },
                resources: {
                  limits: { cpu: '500m', memory: '256Mi' },
                  requests: { cpu: '100m', memory: '128Mi' },
                },
              },
            ],
          },
        },
      },
    },
  ],
  null,
  2,
);

const NON_COMPLIANT_MANIFEST = JSON.stringify(
  [
    {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: { name: 'legacy-app', namespace: 'default' },
      spec: {
        template: {
          spec: {
            containers: [
              {
                name: 'web',
                image: 'node:latest',
                securityContext: { privileged: true },
              },
            ],
          },
        },
      },
    },
  ],
  null,
  2,
);

function describeViolation(raw: unknown): { code: string; detail: string } {
  if (typeof raw !== 'string') {
    const obj = raw as { rule?: string; message?: string };
    return {
      code: obj?.rule ?? 'POLICY',
      detail: obj?.message ?? 'Policy guardrail failed.',
    };
  }
  const parts = raw.split(':');
  const code = parts[parts.length - 1] ?? 'POLICY';
  const target = parts.slice(0, -1).join(' › ');
  const descriptions: Record<string, string> = {
    NAMESPACE:
      'Namespace must be an approved Chaski environment (chaski-dev, chaski-qa, or chaski-prod-local).',
    LABEL:
      'Missing required label "app.kubernetes.io/name" for ownership and catalog traceability.',
    SECURITY:
      'Container must run as non-root (UID != 0), use readOnlyRootFilesystem, disable privilege escalation, and drop ALL Linux capabilities.',
    RESOURCES:
      'Container must define both CPU and memory requests and limits.',
    IMAGE_DIGEST:
      'Container image must be pinned by immutable @sha256: digest (mutable tags like :latest are blocked).',
    HOST_NAMESPACE:
      'hostNetwork, hostPID, and hostIPC are prohibited for workload isolation.',
    VOLUME:
      'Only emptyDir, configMap, or secret volumes are permitted.',
    EXTERNAL_SERVICE:
      'Services must use ClusterIP without externalIPs or externalName.',
    UNSUPPORTED_KIND:
      'Only Pod, Deployment, and Service manifests are allowed.',
    CONTAINERS: 'Workload spec must define at least one container.',
  };
  return {
    code,
    detail: `${target ? `[${target}] ` : ''}${
      descriptions[code] ?? raw
    }`,
  };
}

export function AssistancePanel() {
  const discovery = useApi(discoveryApiRef);
  const api = useApi(fetchApiRef);

  const [subTab, setSubTab] = useState<OpsSubTab>('fix');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 1. AI Code Fix state
  const [fixRepoId, setFixRepoId] = useState('');
  const [fixBaseSha, setFixBaseSha] = useState('');
  const [fixTargetBranch, setFixTargetBranch] = useState('main');
  const [context, setContext] = useState(FIX_PRESETS[0].prompt);
  const [proposal, setProposal] = useState<{
    provider: 'gemini' | 'ollama' | 'fixture';
    model?: string;
    diff: string;
    explanation?: string;
    risks?: string[];
  } | null>(null);
  const [prOutcome, setPrOutcome] = useState<{
    branch?: string;
    prUrl?: string;
    prNumber?: number;
    message?: string;
  } | null>(null);

  // 2. K8s Policy Check state
  const [manifests, setManifests] = useState(COMPLIANT_MANIFEST);
  const [policyOutcome, setPolicyOutcome] = useState<{
    decision?: string;
    violations?: unknown[];
  } | null>(null);

  // 3. Fleet Image Campaign state
  const [targets, setTargets] = useState<string[]>([]);
  const [selectedPresetImage, setSelectedPresetImage] = useState(
    APPROVED_IMAGES[0].value,
  );
  const [customImage, setCustomImage] = useState('');
  const [planKey, setPlanKey] = useState(() => crypto.randomUUID());
  const [lastPlanId, setLastPlanId] = useState('');
  const [campaignOutcome, setCampaignOutcome] = useState<{
    status?: string;
    planId?: string;
    results?: Array<{
      repositoryName?: string;
      repositoryId?: string;
      status?: string;
      prUrl?: string;
      reason?: string;
    }>;
  } | null>(null);

  // 4. Credential Rotation state
  const [secretService, setSecretService] = useState('');
  const [rotationOutcome, setRotationOutcome] = useState<{
    serviceName?: string;
    version?: number;
    rotatedAt?: string;
    status?: string;
  } | null>(null);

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

  const effectiveImage =
    selectedPresetImage === '__custom__' ? customImage : selectedPresetImage;
  const imageHasDigest = effectiveImage.includes('@sha256:');

  async function postJson(route: string, body: unknown) {
    setBusy(true);
    setErrorMsg('');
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
      if (!response.ok) {
        setErrorMsg(
          data.message ?? `Request rejected (HTTP ${response.status}).`,
        );
        return null;
      }
      return data;
    } catch {
      setErrorMsg('Unable to complete the request. Please try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function generateFix() {
    setPrOutcome(null);
    const repoName =
      repositories.value?.find(r => r.id === fixRepoId)?.name ??
      'chaski-service';
    const enrichedPrompt = `Repository: ${repoName}\nRequest: ${context.trim()}`;
    const data = await postJson('fix/proposals', {
      provider: 'gemini',
      context: enrichedPrompt,
    });
    if (data && typeof data.diff === 'string') {
      setProposal({
        provider:
          data.provider === 'gemini'
            ? 'gemini'
            : data.provider === 'ollama'
              ? 'ollama'
              : 'fixture',
        model: data.model,
        diff: data.diff,
        explanation: data.explanation,
        risks: Array.isArray(data.risks) ? data.risks : [],
      });
    }
  }

  async function applyFix() {
    if (!proposal || !fixRepoId || !fixBaseSha) return;
    const data = await postJson('fix/apply', {
      repositoryId: fixRepoId,
      baseSha: fixBaseSha,
      targetBranch: fixTargetBranch,
      diff: proposal.diff,
      provider: proposal.provider,
      explanation: proposal.explanation,
    });
    if (data) {
      setPrOutcome({
        branch: data.branch,
        prUrl: data.prUrl ?? data.url,
        prNumber: data.prNumber,
        message:
          'Draft pull request created for human review (auto-merge disabled).',
      });
    }
  }

  async function validateManifests() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(manifests);
    } catch {
      setErrorMsg('Invalid JSON syntax. Please check your manifest array.');
      return;
    }
    const data = await postJson('operations/validate-manifests', {
      manifests: parsed,
    });
    if (data) {
      setPolicyOutcome({
        decision: data.decision ?? (data.valid ? 'PASS' : 'FAIL'),
        violations: Array.isArray(data.violations) ? data.violations : [],
      });
    }
  }

  function handleManifestUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setManifests(reader.result);
        setPolicyOutcome(null);
        setErrorMsg('');
      }
    };
    reader.readAsText(file);
  }

  async function saveCampaign() {
    setCampaignOutcome(null);
    const data = await postJson('operations/campaign-plans', {
      repositoryIds: targets,
      image: effectiveImage,
    });
    if (data && typeof data.id === 'string') {
      setLastPlanId(data.id);
      setCampaignOutcome({
        status: 'PLANNED',
        planId: data.id,
        results: [],
      });
    }
  }

  async function executeCampaign() {
    if (!lastPlanId) return;
    const data = await postJson(
      `operations/campaign-plans/${lastPlanId}/execute`,
      {},
    );
    if (data) {
      setCampaignOutcome({
        status: data.status ?? 'COMPLETED',
        planId: lastPlanId,
        results: Array.isArray(data.results) ? data.results : [],
      });
    }
  }

  async function rotateCredential() {
    if (!secretService) return;
    const data = await postJson('operations/secrets/rotate', {
      serviceName: secretService,
    });
    if (data) {
      setRotationOutcome({
        serviceName: data.serviceName ?? secretService,
        version: data.version,
        rotatedAt: data.rotatedAt,
        status: data.status ?? 'ROTATED',
      });
    }
  }

  return (
    <section className="chaski-panel" aria-labelledby="assistance-title">
      <div className="chaski-panel-header">
        <div>
          <h2 id="assistance-title">Remediation &amp; Operations</h2>
          <p className="chaski-panel-subtitle">
            Guided engineering workflows for AI-assisted remediation, Kubernetes
            security policy checks, sequential fleet image updates, and
            credential rotation.
          </p>
        </div>
      </div>

      <div
        className="chaski-subtabs"
        role="tablist"
        aria-label="Operations workflows"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'fix'}
          className="chaski-subtab"
          onClick={() => {
            setSubTab('fix');
            setErrorMsg('');
          }}
        >
          AI Code Fix
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'policy'}
          className="chaski-subtab"
          onClick={() => {
            setSubTab('policy');
            setErrorMsg('');
          }}
        >
          Kubernetes Policy Check
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'campaign'}
          className="chaski-subtab"
          onClick={() => {
            setSubTab('campaign');
            setErrorMsg('');
          }}
        >
          Fleet Image Campaign
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'secrets'}
          className="chaski-subtab"
          onClick={() => {
            setSubTab('secrets');
            setErrorMsg('');
          }}
        >
          Credential Rotation
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="chaski-alert chaski-alert--danger">
          {errorMsg}
        </p>
      )}

      {subTab === 'fix' && (
        <div className="chaski-step-list">
          <div className="chaski-step">
            <div className="chaski-step-head">
              <span className="chaski-step-num">1</span>
              <h3>Select a service and describe what to fix</h3>
            </div>
            <p className="chaski-field-hint">
              Powered by Gemini AI Studio with strict security guardrails (max 3
              files, max 50 lines, never modifies tests or policies, and always
              opens a Draft PR for human review).
            </p>
            <div className="chaski-form-row">
              <label className="chaski-field chaski-field--grow">
                <span className="chaski-field-label">Target Repository</span>
                <select
                  className="chaski-select"
                  value={fixRepoId}
                  onChange={e => {
                    const id = e.target.value;
                    setFixRepoId(id);
                    const match = repositories.value?.find(r => r.id === id);
                    setFixBaseSha(match?.commitSha ?? '');
                  }}
                >
                  <option value="">Select a managed repository…</option>
                  {repositories.value?.map(repo => (
                    <option key={repo.id} value={repo.id}>
                      {repo.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="chaski-field">
                <span className="chaski-field-label">Target Branch</span>
                <input
                  className="chaski-input"
                  value={fixTargetBranch}
                  onChange={e => setFixTargetBranch(e.target.value)}
                />
              </label>
            </div>
            {fixBaseSha && (
              <p className="chaski-field-hint">
                Base commit resolved:{' '}
                <code className="chaski-code">{fixBaseSha.slice(0, 12)}</code>
              </p>
            )}

            <div className="chaski-filter-bar">
              {FIX_PRESETS.map(preset => (
                <button
                  key={preset.label}
                  type="button"
                  className="chaski-filter-btn"
                  aria-pressed={context === preset.prompt}
                  onClick={() => setContext(preset.prompt)}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <label className="chaski-field">
              <span className="chaski-field-label">
                Describe the remediation in plain language ({context.length}
                /8000)
              </span>
              <textarea
                className="chaski-textarea"
                value={context}
                maxLength={8000}
                placeholder="Example: Add X-Content-Type-Options: nosniff header to all responses in src/app.ts…"
                onChange={e => setContext(e.target.value)}
              />
            </label>
            <div className="chaski-actions">
              <button
                type="button"
                className="chaski-btn chaski-btn--primary"
                disabled={busy || !context.trim()}
                onClick={generateFix}
              >
                {busy ? 'Generating with Gemini…' : 'Generate Fix Proposal'}
              </button>
            </div>
          </div>

          {proposal && (
            <div className="chaski-step">
              <div className="chaski-step-head">
                <span className="chaski-step-num">2</span>
                <h3>Review proposed patch and open Draft PR</h3>
                {proposal.model && (
                  <span className="chaski-badge chaski-badge--ok">
                    {proposal.model}
                  </span>
                )}
              </div>
              {proposal.explanation && (
                <p style={{ margin: 0 }}>{proposal.explanation}</p>
              )}
              {proposal.risks && proposal.risks.length > 0 && (
                <p className="chaski-field-hint">
                  <strong>Risks to review:</strong> {proposal.risks.join(' · ')}
                </p>
              )}
              <pre className="chaski-output">{proposal.diff}</pre>
              <div className="chaski-actions">
                <button
                  type="button"
                  className="chaski-btn chaski-btn--primary"
                  disabled={busy || !fixRepoId || !fixBaseSha}
                  onClick={applyFix}
                >
                  Open Draft PR
                </button>
                {!fixRepoId && (
                  <span className="chaski-field-hint">
                    Select a target repository in Step 1 to open a draft PR.
                  </span>
                )}
              </div>
              {prOutcome && (
                <div className="chaski-alert chaski-alert--ok" role="status">
                  <strong>{prOutcome.message}</strong>
                  {prOutcome.branch && (
                    <span>
                      {' '}
                      Branch:{' '}
                      <code className="chaski-code">{prOutcome.branch}</code>
                    </span>
                  )}
                  {prOutcome.prUrl && (
                    <span>
                      {' '}
                      ·{' '}
                      <a
                        href={prOutcome.prUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View Draft PR #{prOutcome.prNumber ?? ''}
                      </a>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'policy' && (
        <div className="chaski-step-list">
          <div className="chaski-step">
            <div className="chaski-step-head">
              <span className="chaski-step-num">1</span>
              <h3>Provide Kubernetes workload manifests</h3>
            </div>
            <p className="chaski-field-hint">
              Validates workloads against Chaski security guardrails: approved
              namespace, ownership labels, non-root user, read-only root
              filesystem, dropped capabilities, CPU/memory limits, and
              digest-pinned images.
            </p>
            <div className="chaski-actions">
              <label className="chaski-btn chaski-btn--sm">
                Upload JSON File
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleManifestUpload}
                  style={{ display: 'none' }}
                />
              </label>
              <button
                type="button"
                className="chaski-btn chaski-btn--ghost chaski-btn--sm"
                onClick={() => {
                  setManifests(COMPLIANT_MANIFEST);
                  setPolicyOutcome(null);
                }}
              >
                Load Compliant Sample
              </button>
              <button
                type="button"
                className="chaski-btn chaski-btn--ghost chaski-btn--sm"
                onClick={() => {
                  setManifests(NON_COMPLIANT_MANIFEST);
                  setPolicyOutcome(null);
                }}
              >
                Load Non-Compliant Sample
              </button>
            </div>
            <label className="chaski-field">
              <span className="chaski-field-label">
                Workload Manifests (JSON array)
              </span>
              <textarea
                className="chaski-textarea"
                style={{ minHeight: 160 }}
                value={manifests}
                onChange={e => setManifests(e.target.value)}
              />
            </label>
            <div className="chaski-actions">
              <button
                type="button"
                className="chaski-btn chaski-btn--primary"
                disabled={busy}
                onClick={validateManifests}
              >
                {busy ? 'Validating…' : 'Run Security Policy Check'}
              </button>
            </div>
          </div>

          {policyOutcome && (
            <div className="chaski-step">
              <div className="chaski-step-head">
                <span className="chaski-step-num">2</span>
                <h3>Policy Evaluation Result</h3>
                <span
                  className={`chaski-badge ${
                    policyOutcome.decision === 'PASS'
                      ? 'chaski-badge--ok'
                      : 'chaski-badge--danger'
                  }`}
                >
                  {policyOutcome.decision}
                </span>
              </div>
              {policyOutcome.violations &&
              policyOutcome.violations.length > 0 ? (
                <ul className="chaski-checklist">
                  {policyOutcome.violations.map((v, idx) => {
                    const parsed = describeViolation(v);
                    return (
                      <li key={idx} className="chaski-check-row">
                        <span>
                          <strong>{parsed.code}:</strong> {parsed.detail}
                        </span>
                        <span className="chaski-badge chaski-badge--danger">
                          FAIL
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="chaski-alert chaski-alert--ok" role="status">
                  All checked manifests passed Chaski workload security
                  policies.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'campaign' && (
        <div className="chaski-step-list">
          <div className="chaski-step">
            <div className="chaski-step-head">
              <span className="chaski-step-num">1</span>
              <h3>Select target repositories</h3>
            </div>
            <p className="chaski-field-hint">
              Roll out an approved base container image across multiple services
              safely. Chaski opens one draft PR at a time (concurrency = 1) with
              auto-merge disabled.
            </p>
            {Boolean(repositories.value?.length) ? (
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
            ) : (
              <p className="chaski-empty">
                No managed repositories available for fleet updates.
              </p>
            )}
          </div>

          <div className="chaski-step">
            <div className="chaski-step-head">
              <span className="chaski-step-num">2</span>
              <h3>Choose an approved digest-pinned base image</h3>
            </div>
            <div className="chaski-form-row">
              <label className="chaski-field chaski-field--grow">
                <span className="chaski-field-label">Approved Base Image</span>
                <select
                  className="chaski-select"
                  value={selectedPresetImage}
                  onChange={e => {
                    setSelectedPresetImage(e.target.value);
                    setPlanKey(crypto.randomUUID());
                  }}
                >
                  {APPROVED_IMAGES.map(item => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {selectedPresetImage === '__custom__' && (
              <label className="chaski-field">
                <span className="chaski-field-label">
                  Custom Image (must include @sha256: digest)
                </span>
                <input
                  className="chaski-input"
                  value={customImage}
                  onChange={e => {
                    setCustomImage(e.target.value);
                    setPlanKey(crypto.randomUUID());
                  }}
                  placeholder="node@sha256:…"
                />
              </label>
            )}
            <p className="chaski-field-hint">
              Selected digest:{' '}
              <code className="chaski-code">
                {effectiveImage || 'Not specified'}
              </code>
            </p>
            <div className="chaski-actions">
              <button
                type="button"
                className="chaski-btn chaski-btn--primary"
                disabled={busy || !targets.length || !imageHasDigest}
                onClick={saveCampaign}
              >
                Save Campaign Plan
              </button>
              <button
                type="button"
                className="chaski-btn"
                disabled={busy || !lastPlanId}
                onClick={executeCampaign}
              >
                Run Sequential Draft PRs
              </button>
            </div>
            {campaignOutcome && (
              <div className="chaski-alert chaski-alert--ok" role="status">
                <strong>Campaign status: {campaignOutcome.status}</strong>
                {campaignOutcome.planId && (
                  <span>
                    {' '}
                    · Plan ID{' '}
                    <code className="chaski-code">
                      {campaignOutcome.planId.slice(0, 8)}
                    </code>
                  </span>
                )}
                {campaignOutcome.results &&
                  campaignOutcome.results.length > 0 && (
                    <ul className="chaski-checklist" style={{ marginTop: 10 }}>
                      {campaignOutcome.results.map((item, idx) => (
                        <li key={idx} className="chaski-check-row">
                          <span>
                            <strong>
                              {item.repositoryName ?? item.repositoryId}
                            </strong>
                            {item.reason ? ` — ${item.reason}` : ''}
                          </span>
                          <span className="chaski-badge">
                            {item.status ?? 'DONE'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'secrets' && (
        <div className="chaski-step">
          <div className="chaski-step-head">
            <span className="chaski-step-num">1</span>
            <h3>Rotate service runtime credential</h3>
          </div>
          <p className="chaski-field-hint">
            Generates a new credential version for the selected service and
            revokes the previous version immediately. Secret values are stored
            outside Git and never displayed in the browser.
          </p>
          <div className="chaski-form-row">
            <label className="chaski-field chaski-field--grow">
              <span className="chaski-field-label">Managed Service</span>
              <select
                className="chaski-select"
                value={secretService}
                onChange={e => {
                  setSecretService(e.target.value);
                  setRotationOutcome(null);
                }}
              >
                <option value="">Select a service…</option>
                {repositories.value?.map(repo => (
                  <option key={repo.id} value={repo.name}>
                    {repo.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="chaski-btn chaski-btn--primary"
              disabled={busy || !secretService}
              onClick={rotateCredential}
            >
              {busy ? 'Rotating…' : 'Rotate Credential'}
            </button>
          </div>
          {rotationOutcome && (
            <div className="chaski-alert chaski-alert--ok" role="status">
              <strong>
                Credential rotated for {rotationOutcome.serviceName}
              </strong>
              {rotationOutcome.version !== undefined && (
                <span> · Active version: v{rotationOutcome.version}</span>
              )}
              <span> · Previous version revoked.</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
