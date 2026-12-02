import type { Knex } from 'knex';
import { GithubSettings } from './github';
import { ingestPullRequest, lockRow, ObservedPullRequest } from './engine';

class PollError extends Error {
  constructor(readonly code: string, readonly retryAt?: number) {
    super(code);
  }
}
export function normalizePullRequest(
  value: any,
  repositoryId: string,
): ObservedPullRequest {
  if (String(value.base?.repo?.id) !== repositoryId)
    throw new PollError('REPOSITORY_CHANGED');
  const pr: ObservedPullRequest = {
    number: value.number,
    headSha: value.head?.sha,
    baseSha: value.base?.sha,
    mergeSha: value.merged_at ? value.merge_commit_sha : null,
    state: value.merged_at ? 'merged' : value.state,
    updatedAt: value.updated_at,
    headRepoId: value.head?.repo?.id ? String(value.head.repo.id) : null,
  };
  if (
    !Number.isSafeInteger(pr.number) ||
    pr.number < 1 ||
    !/^[a-f0-9]{40}$/.test(pr.headSha) ||
    !/^[a-f0-9]{40}$/.test(pr.baseSha) ||
    !Number.isFinite(Date.parse(pr.updatedAt)) ||
    !['open', 'closed', 'merged'].includes(pr.state) ||
    (pr.state === 'merged' && !/^[a-f0-9]{40}$/.test(pr.mergeSha ?? ''))
  )
    throw new PollError('INVALID_GITHUB_RESPONSE');
  return pr;
}

export async function pollRepository(
  database: Knex,
  row: any,
  settings: GithubSettings,
  request: typeof fetch = fetch,
  now = Date.now(),
) {
  if (
    !settings.enabled ||
    !settings.token ||
    row.owner !== settings.owner?.toLowerCase() ||
    !settings.repoPrefix ||
    !row.name.startsWith(settings.repoPrefix) ||
    row.status !== 'COMPLETED'
  )
    return;
  await database('github_cursor')
    .insert({ repository_id: row.id })
    .onConflict('repository_id')
    .ignore();
  try {
    await database.transaction(async trx => {
      const cursor = await lockRow(
        trx('github_cursor').where({ repository_id: row.id }),
        database,
      ).first();
      if (Number(cursor.next_attempt_at) > now) return;
      const observations: ObservedPullRequest[] = [];
      let etag: string | null = null;
      let complete = false;
      let highWater = cursor.high_water;
      const deadline = Date.now() + 60000;
      for (let page = 1; page <= 20; page++) {
        if (Date.now() >= deadline) throw new PollError('POLL_TIMEOUT');
        const headers: Record<string, string> = {
          authorization: `Bearer ${settings.token}`,
          accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        };
        if (page === 1 && cursor.etag) headers['if-none-match'] = cursor.etag;
        let response: Response;
        try {
          response = await request(
            `https://api.github.com/repos/${row.owner}/${row.name}/pulls?state=all&sort=updated&direction=desc&per_page=100&page=${page}`,
            {
              headers,
              redirect: 'error',
              signal: AbortSignal.timeout(
                Math.min(15000, deadline - Date.now()),
              ),
            },
          );
        } catch {
          throw new PollError('NETWORK_ERROR');
        }
        if (page === 1 && response.status === 304) {
          etag = cursor.etag;
          complete = true;
          break;
        }
        if (!response.ok) {
          const limited =
            response.status === 429 ||
            response.headers.get('x-ratelimit-remaining') === '0' ||
            response.headers.has('retry-after');
          if (limited) {
            const retry = Number(response.headers.get('retry-after'));
            const reset =
              Number(response.headers.get('x-ratelimit-reset')) * 1000;
            throw new PollError(
              'RATE_LIMIT',
              Math.max(
                now + 60000,
                Number.isFinite(reset) ? reset : 0,
                Number.isFinite(retry) ? now + retry * 1000 : 0,
              ),
            );
          }
          throw new PollError(
            response.status === 403 ? 'FORBIDDEN' : `HTTP_${response.status}`,
          );
        }
        if (page === 1) etag = response.headers.get('etag');
        const values = await response.json();
        if (!Array.isArray(values))
          throw new PollError('INVALID_GITHUB_RESPONSE');
        let reachedCursor = false;
        for (const value of values) {
          const pr = normalizePullRequest(value, row.repo_id);
          if (cursor.high_water && pr.updatedAt < cursor.high_water) {
            reachedCursor = true;
            break;
          }
          observations.push(pr);
          if (!highWater || pr.updatedAt > highWater) highWater = pr.updatedAt;
        }
        if (reachedCursor || values.length < 100) {
          complete = true;
          break;
        }
      }
      if (!complete) throw new PollError('PAGINATION_LIMIT');
      for (const pr of observations)
        await ingestPullRequest(
          trx,
          row.id,
          pr,
          cursor.last_success_at === null,
          'github-poller',
          now,
        );
      await trx('github_cursor')
        .where({ repository_id: row.id })
        .update({
          etag,
          high_water: highWater,
          status: 'READY',
          failures: 0,
          next_attempt_at: now + 45000,
          last_success_at: now,
          last_error: null,
        });
    });
  } catch (error) {
    const cursor = await database('github_cursor')
      .where({ repository_id: row.id })
      .first();
    const failure =
      error instanceof PollError ? error : new PollError('POLL_ERROR');
    const failures = cursor.failures + 1;
    await database('github_cursor')
      .where({ repository_id: row.id })
      .where(q =>
        q.whereNull('last_success_at').orWhere('last_success_at', '<=', now),
      )
      .update({
        status: failure.code,
        last_error: failure.code,
        failures,
        next_attempt_at:
          failure.retryAt ??
          now +
            Math.min(3600000, 45000 * 2 ** Math.min(failures, 6)) +
            Math.floor(Math.random() * 1000),
      });
  }
}
export async function pollRepositories(
  database: Knex,
  settings: GithubSettings,
) {
  if (
    !settings.enabled ||
    !settings.token ||
    !settings.owner ||
    !settings.repoPrefix
  )
    return;
  // Only completed registrations are managed; never enumerate the organization.
  const rows = await database('bootstrap_operation')
    .where({ status: 'COMPLETED', owner: settings.owner.toLowerCase() })
    .whereNotNull('repo_id')
    .whereNotNull('commit_sha');
  for (const row of rows) await pollRepository(database, row, settings);
}
