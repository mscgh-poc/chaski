import type { Knex } from 'knex';
import { BootstrapError, type BootstrapIdentity } from './bootstrap';
import { exportRunnerEvidence } from './evidenceExport';
import { accessibleRepositories } from './repositories';

export async function qaPromotionPreflight(
  db: Knex,
  identity: BootstrapIdentity,
  jobId: string,
  evidenceRoot?: string,
) {
  if (!/^[a-f0-9-]{36}$/.test(jobId)) {
    throw new BootstrapError(404, 'NOT_FOUND', 'Ejecución no encontrada.');
  }
  const job = await db('engine_job')
    .where({ id: jobId })
    .whereIn('repository_id', accessibleRepositories(db, identity).select('id'))
    .first();
  if (!job) throw new BootstrapError(404, 'NOT_FOUND', 'Ejecución no encontrada.');

  const [deployed, evidence, merge] = await Promise.all([
    db('dev_deployment').where({ job_id: jobId, repository_id: job.repository_id }).first(),
    db('runner_evidence').where({ job_id: jobId, repository_id: job.repository_id }).first(),
    job.type === 'pipeline.merge'
      ? db('domain_event').where({
          id: job.event_id, repository_id: job.repository_id, type: 'pr.merged', origin: 'REAL_GITHUB',
        }).first()
      : undefined,
  ]);
  const result = job.result ? JSON.parse(job.result) : undefined;
  const digest = result?.image?.id;
  const gate = result?.qualityGate;
  const reasons: string[] = [];
  if (!merge || JSON.parse(merge.payload).subjectSha !== job.head_sha) reasons.push('MERGE_REQUIRED');
  if (deployed?.state !== 'HEALTHY' || !/^[a-f0-9]{40}$/.test(deployed.observed_commit) ||
      deployed.sha !== job.head_sha || deployed.digest !== digest) {
    reasons.push('DEV_RELEASE_NOT_HEALTHY');
  }
  if (job.state !== 'SUCCEEDED' || result?.checkout?.sha !== job.head_sha ||
      !/^sha256:[a-f0-9]{64}$/.test(digest) ||
      gate?.decision !== 'PASS' || gate.sha !== job.head_sha || gate.artifactDigest !== digest ||
      !/^[a-f0-9]{64}$/.test(gate.policyDigest) ||
      !evidenceRoot || evidence?.origin !== 'REAL_LOCAL' || evidence.decision !== 'PASS' ||
      evidence.sha !== job.head_sha || evidence.purged_at !== null) {
    reasons.push('VERIFIED_GATE_REQUIRED');
  } else {
    try {
      const { manifest } = await exportRunnerEvidence(db, evidenceRoot, identity, jobId);
      if (manifest.origin !== 'REAL_LOCAL' || manifest.commitSha !== job.head_sha || manifest.runId !== jobId) {
        reasons.push('VERIFIED_GATE_REQUIRED');
      }
    } catch (error) {
      if (!(error instanceof BootstrapError)) throw error;
      reasons.push('VERIFIED_GATE_REQUIRED');
    }
  }

  // The passive HTTP report is diagnostic. There is no promotion-grade
  // runtime attestation producer in this profile yet.
  reasons.push('PROMOTION_RUNTIME_EVIDENCE_REQUIRED');
  return {
    jobId,
    sha: job.head_sha,
    digest: typeof digest === 'string' ? digest : null,
    target: 'qa',
    eligible: false,
    reasons,
  };
}
