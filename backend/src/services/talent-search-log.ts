import { sql } from './db.js';
import { writeAuditLogDirect } from '../middleware/audit.js';
import { semanticCvSearchEnabled } from '../config/features.js';
import {
  buildCvSearchQueryPayload,
  findCollapsibleSearch,
  shapeTalentInsights,
  type TalentInsights,
} from './talent-insights.js';

function rowDate(row: Record<string, unknown>, camel: string, snake: string): Date {
  const value = row[camel] ?? row[snake];
  if (value instanceof Date) return value;
  return new Date(String(value ?? ''));
}

export async function recordCvSearchQuery(params: {
  workspaceId: string;
  userId: string;
  query: string;
  resultCount: number;
  topSimilarity: number | null;
  model: string;
  ip?: string | null;
}): Promise<'collapsed' | 'inserted'> {
  const payload = buildCvSearchQueryPayload({
    query: params.query,
    resultCount: params.resultCount,
    topSimilarity: params.topSimilarity,
    model: params.model,
  });
  if (!payload.query) return 'inserted';

  const recent = await sql`
    SELECT id, payload->>'query' AS query, created_at
    FROM audit_log
    WHERE workspace_id = ${params.workspaceId}
      AND user_id = ${params.userId}
      AND action = 'cv_search.query'
      AND created_at >= NOW() - INTERVAL '60 seconds'
    ORDER BY created_at DESC
  `;

  const match = findCollapsibleSearch(
    recent.map((row) => ({
      id: String(row.id),
      query: String((row.query as string | null) ?? ''),
      at: rowDate(row as Record<string, unknown>, 'createdAt', 'created_at'),
    })),
    payload.query,
  );

  if (match) {
    const payloadJson = JSON.stringify(payload);
    await sql`
      UPDATE audit_log
      SET payload = ${payloadJson}::jsonb,
          created_at = NOW()
      WHERE id = ${match.id}
    `;
    return 'collapsed';
  }

  await writeAuditLogDirect({
    workspaceId: params.workspaceId,
    userId: params.userId,
    action: 'cv_search.query',
    entityType: 'cv_search',
    payload,
    ip: params.ip ?? null,
  });
  return 'inserted';
}

export async function recordCvSearchOpen(params: {
  workspaceId: string;
  userId: string;
  candidateId: string;
  runId: string;
  query: string;
  candidateName?: string | null;
  ip?: string | null;
}): Promise<void> {
  await writeAuditLogDirect({
    workspaceId: params.workspaceId,
    userId: params.userId,
    action: 'cv_search.open',
    entityType: 'candidate',
    entityId: params.candidateId,
    payload: {
      candidate_id: params.candidateId,
      candidate_name: params.candidateName ?? null,
      run_id: params.runId,
      query: params.query.trim() || null,
    },
    ip: params.ip ?? null,
  });
}

export async function fetchTalentInsights(
  workspaceId: string,
  userId: string,
): Promise<TalentInsights> {
  try {
    const [
      [searchAgg],
      recentQueries,
      [internetAgg],
      [pipelineAgg],
    ] = await Promise.all([
      sql`
        SELECT
          COUNT(*)::int AS searches_30d,
          AVG((payload->>'result_count')::numeric) AS avg_results,
          AVG(
            CASE
              WHEN COALESCE((payload->>'result_count')::int, 0) = 0 THEN 1.0
              ELSE 0.0
            END
          ) AS zero_result_rate
        FROM audit_log
        WHERE workspace_id = ${workspaceId}
          AND user_id = ${userId}
          AND action = 'cv_search.query'
          AND created_at >= NOW() - INTERVAL '30 days'
      `,
      sql`
        SELECT payload->>'query' AS query,
               COALESCE((payload->>'result_count')::int, 0) AS result_count,
               created_at
        FROM audit_log
        WHERE workspace_id = ${workspaceId}
          AND user_id = ${userId}
          AND action = 'cv_search.query'
          AND COALESCE(payload->>'query', '') <> ''
        ORDER BY created_at DESC
        LIMIT 5
      `,
      sql`
        SELECT
          COUNT(*)::int AS internet_discoveries_30d,
          COALESCE(SUM(profiles_found), 0)::int AS internet_profiles_30d
        FROM related_profile_discoveries
        WHERE workspace_id = ${workspaceId}
          AND initiated_by = ${userId}
          AND created_at >= NOW() - INTERVAL '30 days'
      `,
      sql`
        SELECT
          COUNT(*) FILTER (WHERE rp.pipeline_status = 'watching')::int AS watching,
          COUNT(*) FILTER (WHERE rp.pipeline_status = 'interested')::int AS interested,
          COUNT(*) FILTER (WHERE rp.pipeline_status = 'reach_out')::int AS reach_out
        FROM related_profiles rp
        JOIN related_profile_discoveries d ON d.id = rp.discovery_id
        WHERE rp.workspace_id = ${workspaceId}
          AND d.initiated_by = ${userId}
      `,
    ]);

    return shapeTalentInsights({
      searches30d: searchAgg?.searches30d ?? searchAgg?.searches_30d,
      avgResults: searchAgg?.avgResults ?? searchAgg?.avg_results,
      zeroResultRate: searchAgg?.zeroResultRate ?? searchAgg?.zero_result_rate,
      recentQueries,
      internetDiscoveries30d:
        internetAgg?.internetDiscoveries30d ?? internetAgg?.internet_discoveries_30d,
      internetProfiles30d:
        internetAgg?.internetProfiles30d ?? internetAgg?.internet_profiles_30d,
      watching: pipelineAgg?.watching,
      interested: pipelineAgg?.interested,
      reachOut: pipelineAgg?.reachOut ?? pipelineAgg?.reach_out,
      cvSearchEnabled: semanticCvSearchEnabled,
    });
  } catch (err) {
    console.error('[talent-insights] failed to load profile talent stats', err);
    return shapeTalentInsights({ cvSearchEnabled: semanticCvSearchEnabled });
  }
}
