import {
  computeMetrics,
  DeploymentRecord,
  formatMetricsCsv,
  IncidentRecord,
} from './metrics';

describe('H13 traceable laboratory metrics', () => {
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const nowMs = Date.UTC(2026, 11, 10, 0, 0, 0);

  it('matches the exact H13 specification numeric test case', () => {
    // 2-day window: 4 applied changes to prod-local (3 healthy, 1 failed after apply).
    // One initially healthy deployment caused a later incident within 24h observation window.
    // Lead times of the 3 healthy changes: 10, 20, 40 minutes -> median = 20.
    // Two recovered incidents: 5 and 15 minutes -> median = 10.
    const t0 = nowMs - 36 * HOUR;
    const deployments: DeploymentRecord[] = [
      {
        deploymentId: 'dep-1',
        repositoryId: 'repo-1',
        commitSha: '1'.repeat(40),
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        applied: true,
        status: 'HEALTHY',
        committedAt: t0,
        appliedAt: t0 + 8 * MIN,
        healthyAt: t0 + 10 * MIN,
      },
      {
        deploymentId: 'dep-2',
        repositoryId: 'repo-1',
        commitSha: '2'.repeat(40),
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        applied: true,
        status: 'HEALTHY',
        committedAt: t0 + HOUR,
        appliedAt: t0 + HOUR + 15 * MIN,
        healthyAt: t0 + HOUR + 20 * MIN,
      },
      {
        deploymentId: 'dep-3',
        repositoryId: 'repo-1',
        commitSha: '3'.repeat(40),
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        applied: true,
        status: 'HEALTHY',
        committedAt: t0 + 2 * HOUR,
        appliedAt: t0 + 2 * HOUR + 30 * MIN,
        healthyAt: t0 + 2 * HOUR + 40 * MIN,
      },
      {
        deploymentId: 'dep-4',
        repositoryId: 'repo-1',
        commitSha: '4'.repeat(40),
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        applied: true,
        status: 'FAILED',
        committedAt: t0 + 3 * HOUR,
        appliedAt: t0 + 3 * HOUR + 5 * MIN,
        healthyAt: null,
      },
      // Duplicate deploymentId must not inflate frequency or CFR
      {
        deploymentId: 'dep-1',
        repositoryId: 'repo-1',
        commitSha: '1'.repeat(40),
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        applied: true,
        status: 'HEALTHY',
        committedAt: t0,
        appliedAt: t0 + 8 * MIN,
        healthyAt: t0 + 10 * MIN,
      },
      // Rejected before mutate and rollback must be excluded from eligible feature deployments
      {
        deploymentId: 'dep-rejected',
        repositoryId: 'repo-1',
        commitSha: '5'.repeat(40),
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        applied: false,
        status: 'REJECTED',
        committedAt: t0 + 4 * HOUR,
        appliedAt: t0 + 4 * HOUR,
        healthyAt: null,
      },
      {
        deploymentId: 'dep-rollback',
        repositoryId: 'repo-1',
        commitSha: '1'.repeat(40),
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        applied: true,
        isRollback: true,
        status: 'HEALTHY',
        committedAt: t0,
        appliedAt: t0 + 5 * HOUR,
        healthyAt: t0 + 5 * HOUR + 2 * MIN,
      },
      // SIMULATED deployment must never leak into REAL_LOCAL metrics
      {
        deploymentId: 'dep-sim',
        repositoryId: 'repo-1',
        commitSha: '6'.repeat(40),
        environment: 'prod-local',
        origin: 'SIMULATED',
        applied: true,
        status: 'HEALTHY',
        committedAt: t0,
        appliedAt: t0 + 1 * MIN,
        healthyAt: t0 + 2 * MIN,
      },
    ];
    const incidents: IncidentRecord[] = [
      {
        incidentId: 'inc-1',
        deploymentId: 'dep-2',
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        detectedAt: t0 + HOUR + 25 * MIN,
        restoredAt: t0 + HOUR + 30 * MIN, // 5 min
      },
      {
        incidentId: 'inc-2',
        deploymentId: 'dep-4',
        environment: 'prod-local',
        origin: 'REAL_LOCAL',
        detectedAt: t0 + 3 * HOUR + 10 * MIN,
        restoredAt: t0 + 3 * HOUR + 25 * MIN, // 15 min
      },
    ];

    const result = computeMetrics(deployments, incidents, {
      windowDays: 2,
      nowMs,
      environment: 'prod-local',
      origin: 'REAL_LOCAL',
      observationHours: 24,
    });

    expect(result.metrics.deploymentFrequency).toMatchObject({
      status: 'OK',
      count: 3,
      value: 1.5,
    });
    expect(result.metrics.changeFailureRate).toMatchObject({
      status: 'OK',
      failedCount: 2,
      eligibleCount: 4,
      value: 50,
      provisional: false,
    });
    expect(result.metrics.leadTime).toMatchObject({
      status: 'OK',
      sampleSize: 3,
      value: 20,
    });
    expect(result.metrics.recoveryTime).toMatchObject({
      status: 'OK',
      recoveredCount: 2,
      value: 10,
      openIncidents: [],
    });

    const csv = formatMetricsCsv(result);
    expect(csv).toContain('chaski-metrics-v1,REAL_LOCAL,prod-local,2,deploymentFrequency,OK,1.5');
    expect(csv).toContain('changeFailureRate,OK,50,%,2/4');
  });

  it('reports NO_DATA (never 0%), provisional cohorts, and open incidents separately', () => {
    const empty = computeMetrics([], [], {
      windowDays: 7,
      nowMs,
      environment: 'prod-local',
      origin: 'REAL_LOCAL',
    });
    expect(empty.metrics.deploymentFrequency.status).toBe('NO_DATA');
    expect(empty.metrics.deploymentFrequency.value).toBeNull();
    expect(empty.metrics.changeFailureRate.status).toBe('NO_DATA');
    expect(empty.metrics.changeFailureRate.value).toBeNull();

    const recentDeploy: DeploymentRecord = {
      deploymentId: 'dep-recent',
      repositoryId: 'repo-1',
      commitSha: '9'.repeat(40),
      environment: 'prod-local',
      origin: 'REAL_LOCAL',
      applied: true,
      status: 'HEALTHY',
      committedAt: null,
      appliedAt: nowMs - 2 * HOUR,
      healthyAt: nowMs - 1 * HOUR,
    };
    const openInc: IncidentRecord = {
      incidentId: 'inc-open',
      deploymentId: 'dep-recent',
      environment: 'prod-local',
      origin: 'REAL_LOCAL',
      detectedAt: nowMs - 30 * MIN,
      restoredAt: null,
    };
    const recent = computeMetrics([recentDeploy], [openInc], {
      windowDays: 7,
      nowMs,
      environment: 'prod-local',
      origin: 'REAL_LOCAL',
    });
    expect(recent.metrics.changeFailureRate.provisional).toBe(true);
    expect(recent.metrics.leadTime.status).toBe('NO_DATA');
    expect(recent.metrics.recoveryTime.status).toBe('NO_DATA');
    expect(recent.metrics.recoveryTime.openIncidents).toEqual([
      { incidentId: 'inc-open', deploymentId: 'dep-recent', elapsedMinutes: 30 },
    ]);
    expect(DAY).toBe(86400000);
  });
});
