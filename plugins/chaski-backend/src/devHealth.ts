import { open } from 'node:fs/promises';
import path from 'node:path';
import type { Knex } from 'knex';
import type { BootstrapIdentity } from './bootstrap';
import { accessibleRepositories } from './repositories';

const limitBytes = 1024 * 1024;
const id = /^[a-f0-9-]{36}$/;
const sha = /^[a-f0-9]{40}$/;
const digest = /^sha256:[a-f0-9]{64}$/;
const states = ['RESTORING', 'RECOVERED', 'ESCALATED'];
type LocalIncident = {
  id: string;
  commit: string;
  digest: string;
  state: string;
  detectedAt: number;
  firstFailureAt?: number;
  reconcileStartedAt?: number;
  reconciledAt?: number;
  recoveredAt?: number;
};

async function readLocal(file: string, tail = false) {
  let handle;
  try {
    handle = await open(file, 'r');
    const { size } = await handle.stat();
    if (!tail && size > limitBytes) throw new Error('Dev health journal exceeds read limit');
    const start = Math.max(0, size - limitBytes);
    const buffer = Buffer.alloc(size - start);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, start);
    const text = buffer.subarray(0, bytesRead).toString('utf8');
    return start > 0 ? text.slice(text.indexOf('\n') + 1) : text;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  } finally {
    await handle?.close();
  }
}

function elapsed(from: unknown, to: unknown) {
  if (typeof from !== 'number' || typeof to !== 'number' ||
      !Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from <= 0 || to < from) return null;
  return to - from;
}

export async function readDevHealth(
  db: Knex,
  identity: BootstrapIdentity,
  directory?: string,
) {
  if (!directory) return { status: 'unavailable', incidents: [] } as const;
  let entries: Record<string, LocalIncident | null>;
  let observations: string;
  try {
    const [journal, history] = await Promise.all([
      readLocal(path.join(directory, 'dev-health.json')),
      readLocal(path.join(directory, 'observed.jsonl'), true),
    ]);
    if (!journal || !history) return { status: 'unavailable', incidents: [] } as const;
    entries = JSON.parse(journal).incidents;
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
      return { status: 'unavailable', incidents: [] } as const;
    }
    observations = history;
  } catch {
    return { status: 'unavailable', incidents: [] } as const;
  }

  const releases = new Map<string, { run: string; sha: string; digest: string }>();
  for (const line of observations.split(/\r?\n/)) {
    if (!line) continue;
    try {
      const release = JSON.parse(line);
      if (release.state === 'HEALTHY' && sha.test(release.commit) &&
          id.test(release.evidenceRun) && sha.test(release.sha) && digest.test(release.digest)) {
        releases.set(release.commit, { run: release.evidenceRun, sha: release.sha, digest: release.digest });
      }
    } catch {
      // An interrupted write can leave a partial line in the local observation log.
    }
  }
  const candidates = Object.entries(entries).flatMap(([commit, incident]) => {
    const release = releases.get(commit);
    if (!incident || !release || incident.commit !== commit || incident.digest !== release.digest ||
        !id.test(incident.id) || !states.includes(incident.state) ||
        elapsed(incident.detectedAt, incident.detectedAt) === null ||
        incident.detectedAt > 8.64e15) return [];
    return [{ commit, incident, release }];
  });
  const runs = [...new Set(candidates.map(({ release }) => release.run))];
  if (!runs.length) return { status: 'available', incidents: [] } as const;
  const rows: { id: string; head_sha: string; result: string | null }[] = await db('engine_job as j')
    .join('runner_evidence as e', function joinEvidence() {
      this.on('e.job_id', 'j.id')
        .andOn('e.repository_id', 'j.repository_id')
        .andOn('e.sha', 'j.head_sha');
    })
    .whereIn('j.repository_id', accessibleRepositories(db, identity).select('id'))
    .whereIn('j.id', runs)
    .where({ 'e.origin': 'REAL_LOCAL', 'e.decision': 'PASS', 'j.state': 'SUCCEEDED' })
    .select('j.id', 'j.head_sha', 'j.result');
  const visible = new Map(rows.map(row => [row.id, row]));

  const incidents = candidates.flatMap(({ commit, incident, release }) => {
    const job = visible.get(release.run);
    if (!job || job.head_sha !== release.sha || !job.result ||
        JSON.parse(job.result).image?.id !== release.digest) return [];
    return [{
      id: incident.id,
      sha: release.sha,
      commit,
      state: incident.state,
      detectedAt: incident.detectedAt,
      detectionMs: elapsed(incident.firstFailureAt, incident.detectedAt),
      reconciliationMs: elapsed(incident.reconcileStartedAt, incident.reconciledAt),
      recoveryMs: elapsed(incident.detectedAt, incident.recoveredAt),
    }];
  }).sort((a, b) => b.detectedAt - a.detectedAt).slice(0, 30);
  return { status: 'available', incidents } as const;
}
