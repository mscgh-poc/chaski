import path from 'node:path';
import { randomUUID } from 'node:crypto';
import knex, { type Knex } from 'knex';
import { reserveBootstrap } from './bootstrap';
import {
  approvePromotion,
  completePromotion,
  listDastRuns,
  listPromotions,
  qaPromotionPreflight,
  recordDastRun,
  requestPromotion,
} from './qaPromotion';
import { queryLaboratoryMetrics } from './metrics';
import { exportRunnerEvidence } from './evidenceExport';

jest.mock('./evidenceExport', () => {
  const actual = jest.requireActual('./evidenceExport');
  return {
    ...actual,
    exportRunnerEvidence: jest.fn(),
  };
});

const operator = {
  userEntityRef: 'user:default/operator',
  ownershipEntityRefs: ['group:default/chaski-operations'],
};
const developer = {
  userEntityRef: 'user:default/developer',
  ownershipEntityRefs: ['group:default/chaski-development'],
};
const approver = {
  userEntityRef: 'user:default/approver',
  ownershipEntityRefs: ['group:default/chaski-approvers'],
};
const viewer = {
  userEntityRef: 'user:default/viewer',
  ownershipEntityRefs: ['group:default/chaski-viewers'],
};

const github = {
  enabled: true,
  token: 'fixture',
  owner: 'mscgh-poc',
  repoPrefix: 'chaski-demo-',
};

const jobId = '11111111-1111-4111-8111-111111111111';
const eventId = '33333333-3333-4333-8333-333333333333';
const sha = 'a'.repeat(40);
const digest = `sha256:${'b'.repeat(64)}`;
const policyDigest = 'c'.repeat(64);
const configDigest = 'd'.repeat(64);
const reportSha256 = 'e'.repeat(64);
const observedCommit = 'f'.repeat(40);

describe('H09 real DAST and QA/prod-local promotions', () => {
  let db: Knex;

  beforeEach(async () => {
    jest.resetAllMocks();
    db = knex({
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    });
    await db.migrate.latest({
      directory: path.join(__dirname, '../migrations'),
    });
    const now = Date.now();
    const { operation } = await reserveBootstrap(
      db,
      github,
      developer,
      'h09-promo-test-0001',
      {
        name: 'chaski-demo-items-v2',
        groupOwner: developer.ownershipEntityRefs[0],
      },
    );
    const repoId = operation.id;
    await db('bootstrap_operation').where({ id: repoId }).update({
      status: 'COMPLETED',
      repo_id: '999',
      commit_sha: sha,
      visibility: 'public',
    });
    await db('domain_event').insert({
      id: eventId,
      dedup_key: 'h09-merge-1',
      repository_id: repoId,
      type: 'pr.merged',
      schema_version: 1,
      aggregate_id: 'fixture',
      occurred_at: new Date(now).toISOString(),
      received_at: now,
      source: 'fixture',
      origin: 'REAL_GITHUB',
      actor_ref: 'service:chaski/fixture',
      correlation_id: eventId,
      payload: JSON.stringify({ subjectSha: sha }),
    });
    await db('engine_job').insert({
      id: jobId,
      repository_id: repoId,
      event_id: eventId,
      logical_key: 'h09-merge-1',
      type: 'pipeline.merge',
      state: 'SUCCEEDED',
      head_sha: sha,
      pull_request: 2,
      correlation_id: eventId,
      created_at: now,
      started_at: now - 10_000,
      finished_at: now,
      result: JSON.stringify({
        checkout: { sha },
        image: { id: digest },
        qualityGate: {
          decision: 'PASS',
          sha,
          artifactDigest: digest,
          policyDigest,
        },
      }),
    });
    await db('runner_evidence').insert({
      job_id: jobId,
      repository_id: repoId,
      actor_ref: operator.userEntityRef,
      sha,
      origin: 'REAL_LOCAL',
      outcome: 'SUCCEEDED',
      decision: 'PASS',
      bundle_id: randomUUID(),
      manifest_hash: '1'.repeat(64),
      zip_hash: '2'.repeat(64),
      created_at: now,
      purged_at: null,
    });
    await db('dev_deployment').insert({
      job_id: jobId,
      repository_id: repoId,
      sha,
      digest,
      state: 'HEALTHY',
      observed_commit: observedCommit,
      updated_at: now,
    });
    jest.mocked(exportRunnerEvidence).mockResolvedValue({
      manifest: { origin: 'REAL_LOCAL', commitSha: sha, runId: jobId },
    } as any);
  });

  afterEach(async () => {
    await db.destroy();
  });

  it('rejects DAST PASS with HIGH findings and subject mismatches', async () => {
    await expect(
      recordDastRun(db, operator, {
        jobId,
        sha,
        digest,
        policyDigest,
        configDigest,
        scanner: 'owasp-zap',
        scanTypes: ['baseline', 'api'],
        decision: 'PASS',
        highCount: 1,
        reportSha256,
      }),
    ).rejects.toMatchObject({ status: 409, code: 'DAST_POLICY_VIOLATION' });

    await expect(
      recordDastRun(db, operator, {
        jobId,
        sha: '0'.repeat(40),
        digest,
        policyDigest,
        configDigest,
        scanner: 'owasp-zap',
        scanTypes: ['baseline'],
        decision: 'PASS',
        reportSha256,
      }),
    ).rejects.toMatchObject({ status: 409, code: 'DAST_SUBJECT_MISMATCH' });

    await expect(
      recordDastRun(db, viewer, {
        jobId,
        sha,
        digest,
        policyDigest,
        configDigest,
        scanner: 'owasp-zap',
        scanTypes: ['baseline'],
        decision: 'PASS',
        reportSha256,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('enforces DAST PASS, configDigest invalidation, QA prerequisite, distinct approver, subject binding, and feeds H13 metrics', async () => {
    // 1. DAST FAIL still blocks QA
    await recordDastRun(db, operator, {
      jobId,
      sha,
      digest,
      policyDigest,
      configDigest,
      scanner: 'owasp-zap',
      scanTypes: ['baseline', 'api'],
      decision: 'FAIL',
      highCount: 1,
      reportSha256,
    });
    await expect(
      requestPromotion(db, developer, { jobId, targetEnv: 'qa', configDigest }, 'fixture'),
    ).rejects.toMatchObject({ status: 409, code: 'PROMOTION_BLOCKED' });

    // 2. DAST PASS enables QA for matching configDigest, but changed configDigest invalidates it
    const dastPass = await recordDastRun(db, operator, {
      jobId,
      sha,
      digest,
      policyDigest,
      configDigest,
      scanner: 'owasp-zap',
      scanTypes: ['baseline', 'api'],
      decision: 'PASS',
      highCount: 0,
      mediumCount: 0,
      reportSha256,
    });
    expect(dastPass.decision).toBe('PASS');
    expect((await listDastRuns(db, operator)).length).toBe(2);

    const eligible = await qaPromotionPreflight(db, operator, jobId, 'fixture', configDigest);
    expect(eligible.eligible).toBe(true);
    expect(eligible.dastRunId).toBe(dastPass.id);

    const invalidated = await qaPromotionPreflight(db, operator, jobId, 'fixture', '9'.repeat(64));
    expect(invalidated.eligible).toBe(false);
    expect(invalidated.reasons).toContain('PROMOTION_RUNTIME_EVIDENCE_REQUIRED');

    // 3. Cannot promote to prod-local before QA is HEALTHY
    await expect(
      requestPromotion(db, developer, { jobId, targetEnv: 'prod-local', configDigest }, 'fixture'),
    ).rejects.toMatchObject({ status: 409, code: 'QA_RELEASE_REQUIRED' });

    // 4. Promote to QA and complete as HEALTHY
    const qaPromo = await requestPromotion(
      db,
      developer,
      { jobId, targetEnv: 'qa', configDigest },
      'fixture',
    );
    expect(qaPromo.state).toBe('APPROVED');
    const qaDone = await completePromotion(db, operator, qaPromo.id, {
      state: 'HEALTHY',
      observedCommit,
    });
    expect(qaDone.state).toBe('HEALTHY');

    // 5. Request prod-local -> PENDING_APPROVAL
    const prodPromo = await requestPromotion(
      db,
      developer,
      { jobId, targetEnv: 'prod-local', configDigest },
      'fixture',
    );
    expect(prodPromo.state).toBe('PENDING_APPROVAL');

    // Self-approval rejected even if actor had approvers group
    await expect(
      approvePromotion(
        db,
        {
          userEntityRef: developer.userEntityRef,
          ownershipEntityRefs: ['group:default/chaski-approvers'],
        },
        prodPromo.id,
        { digest, policyDigest, configDigest },
      ),
    ).rejects.toMatchObject({ status: 403, code: 'SELF_APPROVAL_FORBIDDEN' });

    // Subject mismatch rejected
    await expect(
      approvePromotion(db, approver, prodPromo.id, {
        digest,
        policyDigest,
        configDigest: '9'.repeat(64),
      }),
    ).rejects.toMatchObject({ status: 409, code: 'SUBJECT_MISMATCH' });

    // Distinct approver with exact subject succeeds
    const approved = await approvePromotion(db, approver, prodPromo.id, {
      digest,
      policyDigest,
      configDigest,
    });
    expect(approved.state).toBe('APPROVED');
    expect(approved.approvedBy).toBe(approver.userEntityRef);

    // Complete prod-local HEALTHY
    const prodDone = await completePromotion(db, operator, prodPromo.id, {
      state: 'HEALTHY',
      observedCommit,
    });
    expect(prodDone.state).toBe('HEALTHY');
    expect((await listPromotions(db, operator)).length).toBe(2);

    // 6. H13 REAL_LOCAL metrics now reflect the real prod-local cohort (without mixing SIMULATED)
    const realMetrics = await queryLaboratoryMetrics(db, operator, {
      environment: 'prod-local',
      origin: 'REAL_LOCAL',
      windowDays: 7,
    });
    expect(realMetrics.metrics.deploymentFrequency.status).toBe('OK');
    expect(realMetrics.metrics.deploymentFrequency.count).toBe(1);
    expect(realMetrics.metrics.changeFailureRate.value).toBe(0);

    const simMetrics = await queryLaboratoryMetrics(db, operator, {
      environment: 'prod-local',
      origin: 'SIMULATED',
      windowDays: 7,
    });
    expect(simMetrics.metrics.deploymentFrequency.status).toBe('NO_DATA');
  });

  it('rejects expired prod-local approval requests', async () => {
    await recordDastRun(db, operator, {
      jobId,
      sha,
      digest,
      policyDigest,
      configDigest,
      scanner: 'owasp-zap',
      scanTypes: ['baseline'],
      decision: 'PASS',
      reportSha256,
    });
    const qaPromo = await requestPromotion(
      db,
      developer,
      { jobId, targetEnv: 'qa', configDigest },
      'fixture',
    );
    await completePromotion(db, operator, qaPromo.id, {
      state: 'HEALTHY',
      observedCommit,
    });
    const prodPromo = await requestPromotion(
      db,
      developer,
      { jobId, targetEnv: 'prod-local', configDigest },
      'fixture',
    );
    await db('real_promotion')
      .where({ id: prodPromo.id })
      .update({ expires_at: Date.now() - 1000 });

    await expect(
      approvePromotion(db, approver, prodPromo.id, {
        digest,
        policyDigest,
        configDigest,
      }),
    ).rejects.toMatchObject({ status: 409, code: 'PROMOTION_EXPIRED' });
  });
});
