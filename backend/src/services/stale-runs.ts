import { writeAuditLogDirect } from '../middleware/audit.js';
import { alertRunFailed } from './alerting.js';
import { sql, withRlsBypass } from './db.js';

/** Default: fail in-progress/queued runs with no new candidate for 20 minutes. */
export const DEFAULT_STALE_RUN_IDLE_MS = 20 * 60 * 1000;

export const STALE_RUN_ERROR =
  'Screening stopped because it stalled (server restart or a hung download/AI call). Run screening again.';

export type StaleRunFailStats = {
  failedCount: number;
  runIds: string[];
};

type StaleRunRow = {
  id: string;
  workspaceId: string;
  ownerId: string | null;
  jobId: string;
  cvCount: number | null;
};

function staleIdleMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.STALE_RUN_IDLE_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_STALE_RUN_IDLE_MS;
}

/**
 * Mark screening runs failed when they have been in_progress/queued with no
 * candidate progress for STALE_RUN_IDLE_MS. Scoring is in-process and CV
 * sources are not persisted, so a dead worker cannot resume.
 */
export async function failStaleScreeningRuns(
  idleMs: number = staleIdleMs(),
): Promise<StaleRunFailStats> {
  return withRlsBypass(async () => {
    const cutoff = new Date(Date.now() - idleMs);
    const rows = await sql<StaleRunRow[]>`
      UPDATE screening_runs sr
      SET
        status = 'failed',
        error_message = ${STALE_RUN_ERROR},
        completed_at = NOW()
      WHERE sr.status IN ('in_progress', 'queued')
        AND COALESCE(
          (SELECT MAX(rc.created_at) FROM run_candidates rc WHERE rc.run_id = sr.id),
          sr.started_at,
          sr.created_at
        ) < ${cutoff}
      RETURNING sr.id, sr.workspace_id, sr.owner_id, sr.job_id, sr.cv_count
    `;

    const jobIds = [...new Set(rows.map((r) => r.jobId).filter(Boolean))];
    const jobNames = new Map<string, string>();
    if (jobIds.length) {
      const jobs = await sql<{ id: string; name: string }[]>`
        SELECT id, name FROM job_profiles WHERE id IN ${sql(jobIds)}
      `;
      for (const job of jobs) jobNames.set(job.id, job.name);
    }

    for (const row of rows) {
      await writeAuditLogDirect({
        workspaceId: row.workspaceId,
        userId: row.ownerId,
        action: 'run.failed',
        entityType: 'run',
        entityId: row.id,
        payload: {
          job_id: row.jobId,
          run_id: row.id,
          reason: 'stale',
          error: STALE_RUN_ERROR,
        },
      });

      if (!row.ownerId) continue;
      void alertRunFailed({
        workspaceId: row.workspaceId,
        ownerId: row.ownerId,
        runId: row.id,
        jobName: jobNames.get(row.jobId) ?? 'Job',
        cvCount: row.cvCount ?? 0,
        errorMessage: STALE_RUN_ERROR,
      }).catch((err) => console.error('[alert] stale run failed:', err));
    }

    return { failedCount: rows.length, runIds: rows.map((r) => r.id) };
  });
}
