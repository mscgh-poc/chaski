import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { BootstrapError, type BootstrapIdentity } from './bootstrap';
import { lockRow } from './engine';
import { exportRunnerEvidence, requireOperator } from './evidenceExport';
import type { GithubSettings } from './github';
import { GithubClient } from './publish';

const demo = 'chaski-demo-items-v2';
const durationMs = 9 * 60_000;
const shaPattern = /^[a-f0-9]{40}$/;
const digestPattern = /^sha256:[a-f0-9]{64}$/;
const terminal = ['HEALTHY', 'ERROR', 'CANCELLED'];
const nextState: Record<string, string> = {
  REQUESTED: 'RECONCILING',
  RECONCILING: 'VERIFYING',
  VERIFYING: 'HEALTHY',
};

export async function claimDevDeployment(
  db: Knex,
  identity: BootstrapIdentity,
  settings: GithubSettings,
  evidenceRoot?: string,
  transport?: GithubClient,
) {
  requireOperator(identity);
  if (!settings.enabled || !settings.token || settings.owner !== 'mscgh-poc' ||
      !settings.repoPrefix || !demo.startsWith(settings.repoPrefix) || !evidenceRoot) {
    throw new BootstrapError(503, 'DEV_UNAVAILABLE', 'Despliegue local sin configurar.');
  }
  const repository = await db('bootstrap_operation').where({
    owner: settings.owner, name: demo, status: 'COMPLETED', visibility: 'public',
  }).first();
  if (!repository?.repo_id) return { status: 'NO_RELEASE' };
  const github = transport ?? new GithubClient(settings.token);
  const route = `/repos/${settings.owner}/${demo}`;
  const remote = await github.call('GET', route);
  if (String(remote.id) !== String(repository.repo_id) || remote.default_branch !== 'main') {
    throw new BootstrapError(409, 'DEV_REPOSITORY_CHANGED', 'El repositorio o su rama principal cambió.');
  }
  const head = await github.call('GET', `${route}/git/ref/heads/main`);
  const sha = head.object?.sha;
  if (!shaPattern.test(sha)) throw new BootstrapError(409, 'DEV_HEAD_INVALID', 'SHA de main inválido.');
  const job = await db('engine_job').where({
    repository_id: repository.id, type: 'pipeline.merge', state: 'SUCCEEDED', head_sha: sha,
  }).orderBy('finished_at', 'desc').first();
  if (!job?.result) return { status: 'NO_RELEASE' };
  const event = await db('domain_event').where({
    id: job.event_id, repository_id: repository.id, type: 'pr.merged', origin: 'REAL_GITHUB',
  }).first();
  if (!event || JSON.parse(event.payload).subjectSha !== sha) return { status: 'NO_RELEASE' };
  const pr = await github.call('GET', `${route}/pulls/${job.pull_request}`);
  const result = JSON.parse(job.result);
  const digest = result.image?.id;
  if (pr.merged !== true || pr.merge_commit_sha !== sha || pr.base?.ref !== 'main' ||
      String(pr.base?.repo?.id) !== String(repository.repo_id) ||
      result.checkout?.sha !== sha || !digestPattern.test(digest)) return { status: 'NO_RELEASE' };
  const evidence = await db('runner_evidence').where({
    job_id: job.id, origin: 'REAL_LOCAL', decision: 'PASS', sha,
  }).whereNull('purged_at').first();
  if (!evidence) return { status: 'NO_RELEASE' };
  await exportRunnerEvidence(db, evidenceRoot, identity, job.id);

  return db.transaction(async trx => {
    await lockRow(trx('bootstrap_operation').where({ id: repository.id }), trx).first();
    const now = Date.now();
    const active = await trx('dev_deployment')
      .where({ repository_id: repository.id }).where('lease_until', '>', now).first();
    if (active) return { status: 'BUSY' };
    const existing = await trx('dev_deployment').where({ job_id: job.id }).first();
    if (existing && terminal.includes(existing.state))
      return { status: existing.state };
    await trx('dev_deployment').where({ repository_id: repository.id })
      .whereNot({ job_id: job.id }).where('lease_until', '<=', now)
      .update({ state: 'CANCELLED', lease_token: null, lease_until: null, updated_at: now });
    const previous = await trx('dev_deployment')
      .where({ repository_id: repository.id, state: 'HEALTHY' })
      .orderBy('updated_at', 'desc').first();
    const leaseToken = randomUUID();
    const row = {
      job_id: job.id, repository_id: repository.id, sha, digest,
      state: 'REQUESTED', lease_token: leaseToken, lease_until: now + durationMs,
      previous_job_id: previous?.job_id ?? null, updated_at: now,
    };
    await trx('dev_deployment').insert(row).onConflict('job_id').merge();
    return { status: 'REQUESTED', jobId: job.id, leaseToken, sha, digest, repository: demo };
  });
}

export async function updateDevDeployment(
  db: Knex,
  identity: BootstrapIdentity,
  id: string,
  input: { leaseToken?: string; state?: string; commit?: string },
) {
  requireOperator(identity);
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9-]{36}$/.test(input?.leaseToken ?? '')) {
    throw new BootstrapError(400, 'DEV_INPUT_INVALID', 'Identificador de despliegue inválido.');
  }
  return db.transaction(async trx => {
    const now = Date.now();
    const query = trx('dev_deployment').where({ job_id: id, lease_token: input.leaseToken })
      .where('lease_until', '>', now);
    const row = await lockRow(query.clone(), trx).first();
    const state = input.state ?? '';
    if (!row || ![nextState[row.state], 'ERROR', 'CANCELLED'].includes(state) ||
        (state === 'HEALTHY' && !shaPattern.test(input.commit ?? ''))) {
      throw new BootstrapError(409, 'DEV_TRANSITION_REJECTED', 'Transición o lease no vigente.');
    }
    await query.update({
      state, updated_at: now,
      ...(terminal.includes(state) ? { lease_token: null, lease_until: null } : {}),
      ...(state === 'HEALTHY' ? { observed_commit: input.commit } : {}),
    });
    return { state };
  });
}
